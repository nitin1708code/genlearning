import { useCallback, useEffect, useRef, useState } from "react";
import { portalApi as api } from "../lib/portalApi";

const blank=()=>({id:crypto.randomUUID(),title:"",body:"",category:"Announcement",grade:"",batch:"",status:"draft"});
export default function CoachingUpdatesAdmin({students}) {
  const [draft,setDraft]=useState(blank),[items,setItems]=useState([]),[trash,setTrash]=useState(false),[page,setPage]=useState(0);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const lock=useRef(false),version=useRef(0),editor=useRef(null);
  const load=useCallback(async()=>{
    const v=++version.current;setLoading(true);
    try{const rows=await api("/admin/updates",{trash,page});if(v===version.current){setItems(rows);setError("");}}
    catch(e){if(v===version.current)setError(e.message);}
    finally{if(v===version.current)setLoading(false);}
  },[trash,page]);
  useEffect(()=>{load();return()=>{version.current++;};},[load]);
  const grades=[...new Set([...students.map(s=>s.grade),draft.grade].filter(Boolean))].sort();
  const batches=[...new Set([...students.filter(s=>s.grade===draft.grade).map(s=>s.batch),draft.batch].filter(Boolean))].sort();
  const change=(field,value)=>setDraft(d=>({...d,[field]:value,...(field==="grade"?{batch:""}:{})}));
  async function save(e){
    e.preventDefault();if(lock.current)return;
    const status=e.nativeEvent.submitter?.value || "draft";
    lock.current=true;setBusy(true);setError("");setNotice("");
    try{await api("/admin/updates",{action:"save",update:{...draft,status}});setDraft(blank());setNotice(status==="published"?"Update published to the selected parents.":"Draft saved. Parents cannot see it.");await load();}
    catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
  }
  async function move(item,action){
    if(lock.current || (action==="trash"&&!window.confirm(`Remove “${item.title}” from parents' updates? You can restore it as a draft.`)))return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    try{await api("/admin/updates",{action,id:item.id});if(draft.id===item.id)setDraft(blank());setNotice(action==="trash"?"Update removed. It is available in Removed updates.":"Restored as a draft. Publish it when ready.");await load();}
    catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
  }
  return <div className="pp-announcements-admin">
    <p className="pp-admin-intro">Share schedules, holidays, exams and coaching news. Only published updates appear in the selected families’ portals.</p>
    {error&&<div className="pp-alert" role="alert">{error}</div>}{notice&&<div className="pp-notice" role="status">{notice}</div>}
    <section className="pp-card" ref={editor}><h2>{items.some(i=>i.id===draft.id)?"Edit update":"Write an update"}</h2>
      <form onSubmit={save}><fieldset disabled={busy}>
        <label>Title<input required maxLength={160} value={draft.title} onChange={e=>change("title",e.target.value)}/></label>
        <div className="pp-update-fields"><label>Type<select value={draft.category} onChange={e=>change("category",e.target.value)}>{["Announcement","Schedule","Holiday","Exam"].map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Audience<select value={draft.grade||""} onChange={e=>change("grade",e.target.value)}><option value="">All linked students</option>{grades.map(g=><option key={g} value={g}>Class {g}</option>)}</select></label>
        <label>Batch<select disabled={!draft.grade} value={draft.batch||""} onChange={e=>change("batch",e.target.value)}><option value="">All batches</option>{batches.map(b=><option key={b}>{b}</option>)}</select></label></div>
        <label>Update details<textarea required rows={6} maxLength={6000} value={draft.body} onChange={e=>change("body",e.target.value)} placeholder="Include the date, time and any instructions for parents."/></label>
        <div className="pp-update-actions"><button className="pp-primary" type="submit" value="published">{busy?"Saving…":"Publish update"}</button><button className="pp-secondary" type="submit" value="draft">Save as draft</button><button className="pp-secondary" type="button" onClick={()=>setDraft(blank())}>Cancel / new update</button></div>
      </fieldset></form>
    </section>
    <section className="pp-updates-list"><div className="pp-section-title"><h2>{trash?"Removed updates":"Published updates & drafts"}</h2><div className="pp-update-actions"><button disabled={busy||loading} onClick={()=>{setTrash(!trash);setPage(0);}}>{trash?"Back to updates":"Removed updates"}</button><button disabled={busy||loading} onClick={load}>Refresh</button></div></div>
      {loading&&<p role="status">Loading updates…</p>}
      {!loading&&!items.length&&<div className="pp-empty">No updates here yet.</div>}
      {items.map(item=><article className="pp-card pp-update" key={item.id}><div><span className="pp-tag">{item.category} · {trash?"Removed":item.status}</span><time>{new Date(item.updated_at).toLocaleString()}</time></div><h3>{item.title}</h3><p>{item.body}</p><p><strong>Audience:</strong> {item.grade?`Class ${item.grade} · ${item.batch||"All batches"}`:"All linked students"}</p>
        <div className="pp-update-actions">{trash?<button className="pp-secondary" disabled={busy} onClick={()=>move(item,"restore")}>Restore as draft</button>:<><button className="pp-secondary" disabled={busy} onClick={()=>{setDraft({...item,grade:item.grade||"",batch:item.batch||""});editor.current?.scrollIntoView({behavior:"smooth",block:"start"});editor.current?.querySelector("input")?.focus({preventScroll:true});}}>Edit</button><button className="pp-secondary" disabled={busy} onClick={()=>move(item,"trash")}>Remove</button></>}</div>
      </article>)}
      <div className="pp-inbox-pages"><button className="pp-secondary" disabled={busy||loading||!page} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1}</span><button className="pp-secondary" disabled={busy||loading||items.length<25} onClick={()=>setPage(p=>p+1)}>Next</button></div>
    </section>
  </div>;
}
