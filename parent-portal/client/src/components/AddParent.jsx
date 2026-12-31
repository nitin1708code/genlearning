import { useRef, useState } from "react";
import { CheckCircle, Eye, EyeOff, UserPlus } from "lucide-react";
import { portalApi } from "../lib/portalApi";

export default function AddParent({onLinked}) {
  const [created,setCreated]=useState(null);
  const [complete,setComplete]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [reveal,setReveal]=useState(false);
  const saving=useRef(false);
  async function create(e) {
    e.preventDefault();
    if(saving.current)return;
    saving.current=true;setBusy(true);setError("");
    const form=e.currentTarget;
    try {
      const values=Object.fromEntries(new FormData(form));
      const {parent}=await portalApi("/parents",{...values,verified:values.verified==="on"});
      form.reset();setReveal(false);setCreated(parent);
    } catch(e){setError(e.message);}
    finally{saving.current=false;setBusy(false);}
  }
  async function link(e) {
    e.preventDefault();
    if(saving.current)return;
    saving.current=true;setBusy(true);setError("");
    try{
      await portalApi("/students",{...Object.fromEntries(new FormData(e.currentTarget)),email:created.email});
      setComplete(true);
      onLinked();
    } catch(e){setError(e.message);}
    finally{saving.current=false;setBusy(false);}
  }
  return <section className="pp-card pp-parent-create">
    <div className="pp-parent-title"><UserPlus size={23}/><div><h2>Add a Parent</h2><p>Create their login, then connect their child.</p></div></div>
    <ol className="pp-steps"><li className={!created?"current":""}>1 · Parent login</li><li className={created&&!complete?"current":""}>2 · Child details</li><li className={complete?"current":""}>3 · Ready</li></ol>
    {error && <div className="pp-alert" role="alert">{error}</div>}
    {!created ? <form onSubmit={create} className="pp-admin-form">
      <label>Parent / guardian name<input name="name" required maxLength={120} autoComplete="name" placeholder="e.g., Rajesh Sharma"/></label>
      <label>Parent email<input name="email" type="email" required maxLength={254} autoComplete="off" placeholder="parent@example.com"/></label>
      <label>Temporary password<div className="pp-password-input"><input name="password" type={reveal?"text":"password"} required minLength={12} maxLength={72} autoComplete="new-password" aria-describedby="parent-password-help"/><button type="button" aria-label={reveal?"Hide password":"Show password"} onClick={()=>setReveal(v=>!v)}>{reveal?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>
      <p id="parent-password-help">Use at least 12 characters. Share the login privately with the parent. They can change their password after signing in.</p>
      <label className="pp-verified"><input type="checkbox" name="verified" required/>I have checked this guardian’s identity and email against our admission records.</label>
      <button className="pp-primary" disabled={busy}>{busy?"Creating account…":"Create Parent Login"}</button>
    </form> : !complete ? <>
      <div className="pp-notice" role="status">Login created for <strong>{created.name}</strong> · {created.email}. Now add their child to enable the workspace.</div>
      <form className="pp-admin-form" onSubmit={link}>
        {[
          ["name","Student name",120],["admission_code","Admission code",40],
          ["grade","Class",30],["board","Board",50],["batch","Batch",80]
        ].map(([name,label,maxLength])=><label key={name}>{label}<input name={name} required maxLength={maxLength}/></label>)}
        <button className="pp-primary" disabled={busy}>{busy?"Linking child…":"Add Child & Finish"}</button>
      </form>
      <p>If you leave this step, the account stays created. Finish linking later from Students using <strong>{created.email}</strong>.</p>
    </> : <div className="pp-parent-success" role="status">
      <CheckCircle size={38}/><h3>Parent account is ready</h3>
      <p>{created.name} can sign in with <strong>{created.email}</strong> and the temporary password you entered.</p>
      <p>Login page <a href="/login" target="_blank" rel="noreferrer">{window.location.origin}/login</a></p>
      <p>The linked child and private doubt conversations are now available. Academic records will appear when publishing is implemented.</p>
      <button className="pp-primary" onClick={()=>{setCreated(null);setComplete(false);setError("");}}>Add Another Parent</button>
    </div>}
  </section>;
}
