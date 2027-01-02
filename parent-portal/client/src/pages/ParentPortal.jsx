import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Home, Megaphone, MessageSquare, BookOpen, Bell, ArrowUpRight, ChevronRight, LogOut, Search, Send, KeyRound, X, CheckCircle, BarChart3 } from "lucide-react";
import "./ParentPortal.css";
import { portalApi as api } from "../lib/portalApi";
import { requireSupabase } from "../lib/supabase";
import AdminWorkspace from "../components/AdminWorkspace";

const empty = { announcements:[],notes:[],conversations:[],attendance:null,latestTest:null };
function Blank({children}) { return <div className="pp-empty">{children}</div>; }
export default function ParentPortal() {
  const navigate = useNavigate();
  const [account,setAccount] = useState(null);
  const [childId,setChildId] = useState("");
  const [data,setData] = useState(empty);
  const [tab,setTab] = useState("Home");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [search,setSearch] = useState("");
  const [busy,setBusy] = useState(false);
  const [thread,setThread] = useState(null);
  const [reload,setReload] = useState(0);
  const [updatesError,setUpdatesError] = useState("");
  const dialogRef = useRef(null);
  const generation = useRef(0);
  const child = account?.children.find(c => String(c.id) === String(childId));
  async function signOut() {
    try {
      const {error}=await requireSupabase().auth.signOut(); if(error) throw error;
      navigate("/login");
    } catch(e) { setError(e.message); }
  }
  async function loadAccount() {
    setError(""); setLoading(true);
    try { const next = await api("/me"); setAccount(next); setChildId(next.user.admin ? "" : next.children[0]?.id || ""); setReload(n=>n+1); if(next.user.admin || !next.children.length) setLoading(false); }
    catch(e) { setError(e.message); setLoading(false); }
  }
  useEffect(() => { loadAccount(); },[]);
  useEffect(() => {
    if (!childId) return;
    const current = ++generation.current;
    setData(empty); setThread(null); setError(""); setNotice(""); setLoading(true);
    api("/students/"+childId).then(next => { if(current === generation.current) setData(next); })
      .catch(e => { if(current === generation.current) setError(e.message); })
      .finally(() => { if(current === generation.current) setLoading(false); });
    return () => { generation.current++; };
  },[childId,reload]);
  useEffect(()=>{
    if(!childId || loading || account?.user.admin)return;
    let stopped=false,pending=false;
    setUpdatesError("");
    async function refresh(){
      if(stopped||pending||document.visibilityState!=="visible")return;
      pending=true;
      try{const announcements=await api("/students/"+childId+"/updates");if(!stopped){setData(d=>({...d,announcements}));setUpdatesError("");}}
      catch(e){if(!stopped)setUpdatesError("Could not refresh coaching updates. Please check your connection.");}
      finally{pending=false;}
    }
    refresh();const timer=setInterval(refresh,20000);window.addEventListener("focus",refresh);
    return()=>{stopped=true;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[childId,loading,account?.user.admin,tab]);
  useEffect(() => {
    if(!thread) return;
    const previous = document.activeElement;
    const handler = e => {
      if(e.key === "Escape") setThread(null);
      if(e.key !== "Tab") return;
      const nodes = dialogRef.current?.querySelectorAll("button:not(:disabled),textarea,input,a[href]");
      if(!nodes?.length) return;
      if(e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes[nodes.length-1].focus(); }
      else if(!e.shiftKey && document.activeElement === nodes[nodes.length-1]) { e.preventDefault(); nodes[0].focus(); }
    };
    document.addEventListener("keydown",handler);
    return () => { document.removeEventListener("keydown",handler); previous?.focus?.(); };
  },[Boolean(thread)]);
  async function sendQuestion(e) {
    e.preventDefault();
    const form=e.currentTarget, values=Object.fromEntries(new FormData(form));
    setBusy(true); setError("");
    try {
      await api("/students/"+childId+"/conversations", values);
      setData(await api("/students/"+childId));
      setNotice("Your question has been sent to the academy.");
      form.reset();
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  async function openThread(item) {
    setError("");
    const current = generation.current;
    try {
      const result = await api("/conversations/"+item.id);
      if(current === generation.current) setThread(result);
    } catch(e) { setError(e.message); }
  }
  async function reply(e) {
    e.preventDefault(); const form=e.currentTarget; const values=Object.fromEntries(new FormData(form)); setBusy(true);
    try {
      await api("/conversations/"+thread.id+"/messages",values); setThread(await api("/conversations/"+thread.id)); setData(await api("/students/"+childId));
      form.reset();
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  const nav=[["Home",Home],["Coaching Updates",Megaphone],["Ask a Doubt",MessageSquare],["Study Notes",BookOpen]];
  const firstName=account?.user.name?.split(" ")[0] || "there";
  const showHome=tab === "Home";
  if(account?.user.admin) return <AdminWorkspace account={account} onReload={loadAccount} signOut={signOut} accountError={error}/>;
  return <div className="pp-shell">
    <aside className="pp-sidebar">
      <Link className="pp-brand" to="/"><b>G</b><span>GenLearning<small>Parent Portal</small></span></Link>
      <nav aria-label="Parent portal">{nav.map(([label,Icon]) => <button key={label} aria-current={tab===label ? "page":undefined} onClick={() => setTab(label)}><Icon size={17}/>{label}{label==="Coaching Updates" && data.announcements.length>0 && <i>{data.announcements.length}</i>}</button>)}</nav>
      <div className="pp-profile"><span>{account?.user.name || "GEN Learning"}<small>{account?.user.admin ? "Academy administrator":"Parent workspace"}</small></span><button aria-label="Sign out" onClick={signOut}><LogOut size={17}/></button></div>
    </aside>
    <div className="pp-main">
      <header className="pp-header"><div><span className="pp-eyebrow">A LITTLE PROGRESS, EVERY DAY</span><h1>Hello, {firstName}<span className="pp-desktop">. Welcome back.</span></h1></div><div className="pp-header-actions"><Link className="pp-icon" to="/account/password" aria-label="Change password" title="Change password"><KeyRound size={19}/></Link><button className="pp-icon" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={19}/></button><button className="pp-icon" aria-label="View coaching updates" onClick={() => setTab("Coaching Updates")}><Bell size={19}/></button></div></header>
      <div className="pp-content">
        {error && <div className="pp-alert" role="alert">{error} <button onClick={loadAccount}>Retry</button></div>}
        {notice && <div className="pp-notice" role="status">{notice}</div>}
        {updatesError && <div className="pp-alert" role="alert">{updatesError} Updates retry automatically.</div>}
        <div className="pp-child"><div><span className="pp-eyebrow">YOUR CHILD’S LEARNING JOURNEY</span>{account?.children.length ? <select aria-label="Selected child" value={childId} disabled={busy} onChange={e => {setChildId(e.target.value);setData(empty);setThread(null);setLoading(true);}}>{account.children.map(c => <option key={c.id} value={c.id}>{c.name} · Class {c.grade} · {c.batch}</option>)}</select>:<p>No child linked yet</p>}</div><span className="pp-code">{child ? "Admission ID: "+child.admission_code : "GEN LEARNING ACADEMY"}</span></div>
        {loading ? <Blank>Loading your family’s workspace…</Blank> : !child ? <Blank>{account?.user.admin ? <>Start by opening Add Parent to create a guardian login and link their child.</> : <>The academy needs to link your account to your child’s admission record. Please contact the coaching team. <Link to="/contact">Contact academy</Link></>}</Blank> : <>
        {showHome && <><div className="pp-stats"><article><span>Monthly attendance</span><strong>{data.attendance === null ? "—":data.attendance+"%"}</strong><small>{data.attendance === null ? "No attendance published":"Current month"}</small><CheckCircle/></article><article><span>Latest test aggregate</span><strong>{data.latestTest || "—"}</strong><small>{data.latestTest ? "Latest published result":"No results published"}</small><BarChart3/></article><article><span>Doubts answered</span><strong>{data.conversations.filter(c=>c.status==="answered").length} <em>/ {data.conversations.length}</em></strong><small>Your conversations with the academy</small><MessageSquare/></article></div><div className="pp-mobile-actions"><button className="pp-primary" onClick={()=>setTab("Ask a Doubt")}><Send size={15}/>Ask a Doubt</button><button onClick={()=>setTab("Study Notes")}><BookOpen size={15}/>Study Notes</button></div></>}
        <div className={"pp-columns "+(!showHome ? "pp-single":"")}>
          <div>
          {(showHome || tab==="Coaching Updates") && <section><div className="pp-section-title"><h2>Coaching Updates</h2>{showHome && <button onClick={()=>setTab("Coaching Updates")}>View all updates <ArrowUpRight size={13}/></button>}</div>{data.announcements.length ? data.announcements.map(item=><article className="pp-card pp-update" key={item.id}><div><span className={"pp-tag "+(item.category==="Schedule" ? "blue":"")}>{item.category}</span><time dateTime={item.published_at}>{new Date(item.published_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time></div><h3>{item.title}</h3><p>{item.body}</p></article>):<Blank>No coaching updates published yet.</Blank>}</section>}
          {(showHome || tab==="Study Notes") && <section><div className="pp-section-title"><h2>Study Notes Library</h2><label className="pp-search"><Search size={14}/><input aria-label="Search notes" placeholder="Search Physics, Maths…" value={search} onChange={e=>setSearch(e.target.value)}/></label></div><div className="pp-notes">{data.notes.filter(n=>(n.title+" "+n.subject).toLowerCase().includes(search.toLowerCase())).map(note=><article className="pp-card" key={note.id}><span className="pp-size">{note.size}</span><h3>{note.title}</h3><p>{note.description}</p><footer><span>{note.subject}</span><span>Resource</span></footer></article>)}</div>{!data.notes.length && <Blank>Published notes will appear here once resource uploads are enabled.</Blank>}{data.notes.length>0 && !data.notes.some(n=>(n.title+" "+n.subject).toLowerCase().includes(search.toLowerCase())) && <Blank>No notes match your search.</Blank>}</section>}
          </div>
          {(showHome || tab==="Ask a Doubt") && <div><section className="pp-card pp-question"><h2>Send a Doubt</h2><p>Ask the academy directly.<br/>Replies appear in your conversation below.</p><form onSubmit={sendQuestion} key={childId}><label>Subject & Topic<input name="subject" required maxLength={120} placeholder="e.g., Physics — Ch 10 Lens Formula"/></label><label>Question for {child.name}<textarea name="question" required maxLength={4000} rows={4} placeholder="Type your question or worksheet number…"/></label><button className="pp-primary" disabled={busy}>{busy ? "Sending…":"Send Doubt to Academy"}<Send size={14}/></button></form></section>
          <section><div className="pp-section-title"><h2>Recent Doubts</h2><span>{data.conversations.length} conversations</span></div>{data.conversations.map(item=><button className="pp-card pp-thread" key={item.id} onClick={()=>openThread(item)}><span className={"pp-tag "+(item.status==="submitted" ? "amber":"")}>{item.status==="submitted" ? "Pending Reply":"Answered"}</span><h3>{item.subject}</h3><p>{item.status==="submitted" ? "Sent to the academy":"Open conversation and replies"}</p><ChevronRight size={16}/></button>)}{!data.conversations.length && <Blank>No questions yet. Send your first doubt above.</Blank>}</section></div>}
        </div></>}
        <footer className="pp-bottom">GEN Learning Academy <span>Learning together, one day at a time.</span></footer>
      </div>
    </div>
    {thread && <div className="pp-overlay"><section ref={dialogRef} className="pp-dialog" role="dialog" aria-modal="true" aria-label="Doubt conversation"><button className="pp-close" autoFocus aria-label="Close conversation" onClick={()=>setThread(null)}><X/></button><span className="pp-eyebrow">YOUR CONVERSATION</span><h2>{thread.subject}</h2><p className="pp-message">{thread.question}</p>{thread.messages.map(m=><div className="pp-message" key={m.id}><strong>{m.name}</strong><p>{m.body}</p></div>)}<form onSubmit={reply}><label>Reply<textarea name="body" required maxLength={4000} rows={3}/></label><button className="pp-primary" disabled={busy}>Send reply</button></form></section></div>}
  </div>;
}
