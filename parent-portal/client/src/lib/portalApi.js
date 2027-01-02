import { requireSupabase } from "./supabase";
async function result(query) {
  const {data,error} = await query;
  if(error) throw new Error(error.code === "23505" ? "This admission code already exists." : error.message);
  return data;
}
export async function portalApi(path,body) {
  const db=requireSupabase();
  if(path === "/admin/updates") {
    if(body?.action === "save") {
      const {id,title,body:text,category,grade,batch,status}=body.update;
      return result(db.from("portal_announcements").upsert({id,title:title.trim(),body:text.trim(),category,grade:grade||null,batch:batch||null,status},{onConflict:"id"}).select().single());
    }
    if(body?.action === "trash" || body?.action === "restore") {
      return result(db.from("portal_announcements").update(body.action==="trash"?{deleted_at:new Date().toISOString()}:{deleted_at:null,status:"draft"}).eq("id",body.id).select().single());
    }
    let query=db.from("portal_announcements").select("*");
    query=body?.trash?query.not("deleted_at","is",null):query.is("deleted_at",null);
    return result(query.order("created_at",{ascending:false}).order("id").range((body?.page||0)*25,(body?.page||0)*25+24));
  }
  if(path === "/admin/inbox") {
    const {data:{user},error}=await db.auth.getUser();
    if(error || !user) throw new Error("Please sign in again.");
    const profile=await result(db.from("portal_profiles").select("role,active").eq("id",user.id).maybeSingle());
    if(!profile?.active || profile.role!=="admin") throw new Error("Administrator access required.");
    const page=Math.max(0,Math.trunc(Number(body?.page)||0));
    let query=db.from("portal_conversations").select("id,student_id,subject,question,status,created_at,student:portal_students(name,admission_code,grade,batch),parent:portal_profiles!portal_conversations_creator_id_fkey(name)",{count:"exact"});
    if(["submitted","answered","resolved"].includes(body?.status)) query=query.eq("status",body.status);
    if(body?.studentId) query=query.eq("student_id",body.studentId);
    const [list,total,pending]=await Promise.all([
      query.order("created_at",{ascending:false}).order("id").range(page*25,page*25+24),
      db.from("portal_conversations").select("id",{count:"exact",head:true}),
      db.from("portal_conversations").select("id",{count:"exact",head:true}).eq("status","submitted")
    ]);
    for(const response of [list,total,pending]) if(response.error) throw new Error(response.error.message);
    return {items:list.data,count:list.count,total:total.count,pending:pending.count};
  }
  if(path === "/parents" && body) {
    const {data,error}=await db.functions.invoke("portal-create-parent",{body});
    if(error) {
      const details=await error.context?.json?.().catch(()=>null);
      throw new Error(details?.message || "Cannot create parent. Check that portal-create-parent is deployed and sign in as an admin.");
    }
    if(!data?.parent?.id) throw new Error("Account creation was not confirmed. Please check before retrying.");
    return data;
  }
  if(path === "/me") {
    const {data:{user},error}=await db.auth.getUser();
    if(error || !user) throw new Error("Please sign in again.");
    const profile=await result(db.from("portal_profiles").select("name,role,active").eq("id",user.id).maybeSingle());
    if(!profile || !profile.active) throw new Error("Your portal access is not active. Contact the academy.");
    const children=[];
    for(let offset=0;;offset+=200){
      const page=await result(db.from("portal_students").select("*").order("name").order("id").range(offset,offset+199));
      children.push(...page);
      if(page.length<200)break;
    }
    return {user:{name:profile.name,admin:profile.role==="admin"},children};
  }
  if(path === "/students" && body) return {id:await result(db.rpc("portal_add_student",{payload:body}))};
  const parts=path.split("/").filter(Boolean);
  if(parts[0]==="students" && parts[2]==="updates") return result(db.rpc("portal_student_updates",{child:parts[1]}).limit(100));
  if(parts[0]==="students" && parts.length===2) {
    const student=await result(db.from("portal_students").select("id").eq("id",parts[1]).maybeSingle());
    if(!student) throw new Error("Student unavailable.");
    const conversations=await result(db.from("portal_conversations").select("*").eq("student_id",parts[1]).order("created_at",{ascending:false}).limit(50));
    const announcements=await result(db.rpc("portal_student_updates",{child:parts[1]}).limit(100));
    return {conversations,announcements,notes:[],attendance:null,latestTest:null};
  }
  if(parts[0]==="students" && parts[2]==="conversations" && body) return {id:await result(db.rpc("portal_write_question",{
    child:parts[1],topic:body.subject,question_text:body.question,request_key:crypto.randomUUID()
  }))};
  if(parts[0]==="conversations" && parts.length===2) {
    const thread=await result(db.from("portal_conversations").select("*").eq("id",parts[1]).maybeSingle());
    if(!thread) throw new Error("Conversation unavailable.");
    const messages=await result(db.from("portal_messages").select("id,name,body,created_at").eq("conversation_id",thread.id).order("created_at").limit(200));
    return {...thread,messages};
  }
  if(parts[0]==="conversations" && parts[2]==="messages" && body) return {id:await result(db.rpc("portal_write_reply",{
    thread:parts[1],reply_text:body.body,request_key:body.requestId || crypto.randomUUID()
  }))};
  throw new Error("Unsupported portal operation.");
}
