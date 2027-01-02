import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquare, Users, UserPlus, LogOut, KeyRound, RefreshCw, X, ChevronRight, Megaphone } from "lucide-react";
import { portalApi as api } from "../lib/portalApi";
import AddParent from "./AddParent";
import CoachingUpdatesAdmin from "./CoachingUpdatesAdmin";

const statusLabel=status=>({submitted:"Pending reply",answered:"Answered",resolved:"Resolved"}[status] || status);
const dateLabel=value=>new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});

function QueryDialog({item,onClose,onReplied}) {
  const [thread,setThread]=useState(null),[draft,setDraft]=useState("");
  const [error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const dialog=useRef(null),sending=useRef(false),retry=useRef(null);
  const refresh=useCallback(async()=>{setError("");try{setThread(await api("/conversations/"+item.id));}catch(e){setError(e.message);}},[item.id]);
  useEffect(()=>{refresh();},[refresh]);
  useEffect(()=>{
    const previous=document.activeElement;
    const handle=e=>{
      if(e.key==="Escape"&&!sending.current)onClose();
      if(e.key!=="Tab")return;
      const nodes=dialog.current?.querySelectorAll("button:not(:disabled),textarea:not(:disabled)");
      if(!nodes?.length)return;
      if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes[nodes.length-1].focus();}
      else if(!e.shiftKey&&document.activeElement===nodes[nodes.length-1]){e.preventDefault();nodes[0].focus();}
    };
    document.addEventListener("keydown",handle);
    return()=>{document.removeEventListener("keydown",handle);previous?.focus?.();};
  },[onClose]);
  async function send(e){
    e.preventDefault();if(sending.current||!draft.trim())return;
    sending.current=true;setBusy(true);setError("");setNotice("");
    if(retry.current?.body!==draft)retry.current={body:draft,requestId:crypto.randomUUID()};
    try{
      await api("/conversations/"+item.id+"/messages",retry.current);
      retry.current=null;setDraft("");setNotice("Reply sent to the parent.");onReplied();await refresh();
    }catch(e){setError(e.message);}finally{sending.current=false;setBusy(false);}
  }
  return <div className="pp-overlay"><section ref={dialog} className="pp-dialog" role="dialog" aria-modal="true" aria-label="Student query">
    <button className="pp-close" autoFocus aria-label="Close query" disabled={busy} onClick={onClose}><X/></button>
    <span className="pp-eyebrow">STUDENT QUERY</span><h2>{item.subject}</h2>
    <p className="pp-query-context"><strong>{item.student?.name}</strong> · Admission ID: {item.student?.admission_code}<br/>Parent: {item.parent?.name || "Parent"}</p>
    {error&&<div className="pp-alert" role="alert">{error} <button disabled={busy} onClick={refresh}>Retry loading</button></div>}
    {notice&&<div className="pp-notice" role="status">{notice}</div>}
    {!thread?<p>Loading conversation…</p>:<><p className="pp-message">{thread.question}</p>{thread.messages.map(m=><div className="pp-message" key={m.id}><strong>{m.name}</strong><p>{m.body}</p></div>)}
      <form onSubmit={send}><label>Reply to parent<textarea required maxLength={4000} rows={4} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label><button className="pp-primary" disabled={busy||!draft.trim()}>{busy?"Sending…":"Send reply"}</button></form></>}
  </section></div>;
}

export default function AdminWorkspace({account,onReload,signOut,accountError}) {
  const [tab,setTab]=useState("Student Queries"),[status,setStatus]=useState(""),[studentId,setStudentId]=useState(""),[page,setPage]=useState(0);
  const [inbox,setInbox]=useState({items:[],count:0,total:0,pending:0});
  const [loading,setLoading]=useState(true),[error,setError]=useState(""),[selected,setSelected]=useState(null);
  const [studentError,setStudentError]=useState(""),[studentNotice,setStudentNotice]=useState(""),[saving,setSaving]=useState(false);
  const generation=useRef(0),saveLock=useRef(false),pendingRead=useRef(0);
  const load=useCallback(async()=>{
    const id=++generation.current;pendingRead.current=id;setLoading(true);
    try{
      const data=await api("/admin/inbox",{page,status,studentId});
      if(id===generation.current){setInbox(data);setError("");}
    }catch(e){if(id===generation.current)setError(e.message);}
    finally{if(id===generation.current){setLoading(false);pendingRead.current=0;}}
  },[page,status,studentId]);
  useEffect(()=>{
    if(tab!=="Student Queries")return;
    load();
    const refresh=()=>{if(document.visibilityState==="visible"&&!pendingRead.current)load();};
    const timer=setInterval(refresh,20000);window.addEventListener("focus",refresh);
    return()=>{generation.current++;pendingRead.current=0;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[tab,load]);
  const close=useCallback(()=>setSelected(null),[]);
  async function addStudent(e){
    e.preventDefault();if(saveLock.current)return;saveLock.current=true;setSaving(true);setStudentError("");setStudentNotice("");const form=e.currentTarget;
    try{await api("/students",Object.fromEntries(new FormData(form)));form.reset();setStudentNotice("Student added and linked to the parent.");await onReload();}
    catch(e){setStudentError(e.message);}finally{setSaving(false);saveLock.current=false;}
  }
  return <div className="pp-shell">
    <aside className="pp-sidebar"><Link className="pp-brand" to="/"><b>G</b><span>GenLearning<small>Admin Portal</small></span></Link>
      <nav aria-label="Academy administration">{[["Student Queries",MessageSquare],["Coaching Updates",Megaphone],["Add Parent",UserPlus],["Students",Users]].map(([label,Icon])=><button key={label} aria-current={tab===label?"page":undefined} onClick={()=>setTab(label)}><Icon size={17}/>{label}</button>)}</nav>
      <div className="pp-profile"><span>{account.user.name}<small>Academy administrator</small></span><button aria-label="Sign out" onClick={signOut}><LogOut size={17}/></button></div>
    </aside>
    <div className="pp-main"><header className="pp-header"><div><span className="pp-eyebrow">ACADEMY ADMINISTRATION</span><h1>{tab}</h1></div><div className="pp-header-actions"><Link className="pp-icon" to="/account/password" aria-label="Change password"><KeyRound size={19}/></Link><button className="pp-icon" aria-label="Sign out" onClick={signOut}><LogOut size={19}/></button></div></header>
      <main className="pp-content">
        {accountError&&<div className="pp-alert" role="alert">{accountError} <button onClick={onReload}>Retry</button></div>}
        {tab==="Coaching Updates"?<CoachingUpdatesAdmin students={account.children}/>:tab==="Add Parent"?<AddParent onLinked={onReload}/>:tab==="Students"?<>
          <section className="pp-card"><h2>Student directory</h2><p>Admission ID identifies the student. Parents sign in using their email address.</p>
            {account.children.length?<div className="pp-student-list">{account.children.map(child=><article key={child.id}><div><strong>{child.name}</strong><p>Admission ID: {child.admission_code} · Class {child.grade} · {child.batch}</p></div><button className="pp-secondary" onClick={()=>{setStudentId(child.id);setStatus("");setPage(0);setTab("Student Queries");}}>View queries</button></article>)}</div>:<p>No students linked yet. Start with Add Parent.</p>}
          </section>
          <section className="pp-card pp-student-add"><h2>Add a child for an existing parent</h2><p>Use the parent's existing login email to link the admission record.</p>
            {studentError&&<div className="pp-alert" role="alert">{studentError}</div>}{studentNotice&&<div className="pp-notice" role="status">{studentNotice}</div>}
            <form className="pp-admin-form" onSubmit={addStudent}>{[["name","Student name",120],["admission_code","Admission ID",40],["grade","Class",30],["board","Board",50],["batch","Batch",80],["email","Parent email",254]].map(([name,label,max])=><label key={name}>{label}<input required name={name} maxLength={max} type={name==="email"?"email":"text"}/></label>)}<button className="pp-primary" disabled={saving}>{saving?"Saving…":"Add student & link parent"}</button></form>
          </section>
        </>:<>
          <p className="pp-admin-intro">Questions from all linked students and parents. Open a query to read the conversation and reply.</p>
          <div className="pp-stats"><article><span>Students</span><strong>{account.children.length}</strong><small>Linked admission records</small></article><article><span>Pending replies</span><strong>{inbox.pending}</strong><small>Across all students</small></article><article><span>Total queries</span><strong>{inbox.total}</strong><small>Across all students</small></article></div>
          <div className="pp-inbox-filters"><label>Student<select value={studentId} onChange={e=>{setStudentId(e.target.value);setPage(0);}}><option value="">All students</option>{account.children.map(child=><option key={child.id} value={child.id}>{child.name} · ID {child.admission_code}</option>)}</select></label><label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(0);}}><option value="">All queries</option><option value="submitted">Pending reply</option><option value="answered">Answered</option><option value="resolved">Resolved</option></select></label><button className="pp-secondary" disabled={loading} onClick={load}><RefreshCw size={15}/>{loading?"Refreshing…":"Refresh"}</button></div>
          {error&&<div className="pp-alert" role="alert">Could not refresh queries: {error} <button onClick={load}>Retry</button></div>}
          <p className="pp-inbox-caption" role="status">{loading?"Loading queries…":`${inbox.count} matching queries · Refreshes every 20 seconds while this page is visible`}</p>
          {inbox.items.map(item=><button className="pp-card pp-thread pp-admin-query" key={item.id} onClick={()=>setSelected(item)}><span className={"pp-tag "+(item.status==="submitted"?"amber":"")}>{statusLabel(item.status)}</span><h2>{item.subject}</h2><p><strong>{item.student?.name || "Student"}</strong> · Admission ID: {item.student?.admission_code || "—"} · Class {item.student?.grade}</p><p>Parent: {item.parent?.name || "Parent"} · {dateLabel(item.created_at)}</p><p className="pp-query-excerpt">{item.question}</p><ChevronRight size={17}/></button>)}
          {!loading&&!error&&!inbox.items.length&&<div className="pp-empty">No queries match these filters. New parent questions will appear here.</div>}
          <div className="pp-inbox-pages"><button className="pp-secondary" disabled={!page||loading} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(inbox.count/25))}</span><button className="pp-secondary" disabled={loading||(page+1)*25>=inbox.count} onClick={()=>setPage(p=>p+1)}>Next</button></div>
        </>}
        <footer className="pp-bottom">GEN Learning Academy <span>Admin workspace</span></footer>
      </main>
    </div>
    {selected&&<QueryDialog key={selected.id} item={selected} onClose={close} onReplied={load}/>}
  </div>;
}
