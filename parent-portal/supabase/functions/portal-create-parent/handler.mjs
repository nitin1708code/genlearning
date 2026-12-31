// Shared by the deployed Edge Function and Node regression tests.
const headers = {
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Content-Type":"application/json",
  "Cache-Control":"no-store"
};
const json = (status,body) => new Response(JSON.stringify(body),{status,headers});
export function createParentHandler(service) {
  return async function handler(request) {
    if(request.method === "OPTIONS") return new Response(null,{status:204,headers});
    if(request.method !== "POST") return json(405,{message:"Use POST."});
    const authorization=request.headers.get("Authorization");
    if(!authorization?.startsWith("Bearer ") || !authorization.slice(7).trim()) return json(401,{message:"Sign in as an administrator."});
    try {
      // Verify the actual token with Supabase Auth, not a decoded client claim.
      const {data:auth,error:authError}=await service.auth.getUser(authorization.slice(7).trim());
      if(authError || !auth?.user) return json(401,{message:"Your session expired. Sign in again."});
      const {data:profile,error:profileError}=await service.from("portal_profiles")
        .select("role,active").eq("id",auth.user.id).maybeSingle();
      if(profileError) return json(503,{message:"Cannot check administrator access. Please retry."});
      if(!profile?.active || profile.role !== "admin") return json(403,{message:"Only active administrators can add parents."});
      if(!request.headers.get("Content-Type")?.includes("application/json")) return json(415,{message:"Send JSON."});
      const maxBytes=4096;
      if(Number(request.headers.get("Content-Length"))>maxBytes) return json(413,{message:"Request is too large."});
      const reader=request.body?.getReader();
      if(!reader) return json(400,{message:"Enter the parent details."});
      let length=0;const chunks=[];
      while(true) {
        const {done,value}=await reader.read();
        if(done) break;
        length+=value.byteLength;
        if(length>maxBytes){await reader.cancel();return json(413,{message:"Request is too large."});}
        chunks.push(value);
      }
      const bytes=new Uint8Array(length);let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
      let body;
      try {body=JSON.parse(new TextDecoder().decode(bytes));}
      catch {return json(400,{message:"Invalid JSON."});}
      const name=typeof body?.name === "string" ? body.name.trim():"";
      const email=typeof body?.email === "string" ? body.email.trim().toLowerCase():"";
      const password=body?.password;
      if(!name || name.length>120 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== "string" || password.length<12 || new TextEncoder().encode(password).length>72
        || body.verified !== true) return json(400,{message:"Enter a name, valid email and 12–72 byte password. Confirm the guardian identity."});
      // Only the server-side service client can create confirmed Auth users.
      // No requested role/app_metadata is ever passed through.
      const {data,error}=await service.auth.admin.createUser({
        email,password,email_confirm:true,user_metadata:{name}
      });
      if(error) {
        if(["email_exists","user_already_exists","email_already_exists"].includes(error.code))
          return json(409,{message:"This email already has an account. Use Students to link a child to it. Its password has not been changed."});
        if(error.code==="weak_password") return json(400,{message:"Choose a stronger temporary password."});
        return json(503,{message:"Account could not be created. Check the portal setup and retry. If a previous attempt succeeded, use Students to link the child."});
      }
      if(!data?.user?.id) return json(503,{message:"Could not confirm account creation. Check before retrying."});
      return json(201,{parent:{id:data.user.id,name,email}});
    } catch {
      return json(503,{message:"Account service is temporarily unavailable. Please retry."});
    }
  };
}
