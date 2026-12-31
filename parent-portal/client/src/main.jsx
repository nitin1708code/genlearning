import { StrictMode, createContext, useContext, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from "react-router-dom";
import ParentPortal from "./pages/ParentPortal";
import InstallApp from "./components/InstallApp";
import { configured, supabase, requireSupabase } from "./lib/supabase";
import "./styles.css";
const Auth = createContext({session:null,ready:false});
function AuthProvider({children}) {
  const [state,setState]=useState({session:null,ready:!configured});
  useEffect(()=>{
    if(!supabase) return;
    let live=true, changed=false;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      changed=true; if(live) setState({session,ready:true});
    });
    supabase.auth.getSession().then(({data,error})=>{if(live && !changed)setState({session:error ? null:data.session,ready:true});}).catch(()=>{if(live)setState({session:null,ready:true});});
    return ()=>{live=false;subscription.unsubscribe();};
  },[]);
  return <Auth.Provider value={state}>{children}</Auth.Provider>;
}
function Login() {
  const navigate = useNavigate();
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const {email,password}=Object.fromEntries(new FormData(e.currentTarget));
      const {error}=await requireSupabase().auth.signInWithPassword({email:email.trim(),password});
      if(error) throw error;
      navigate("/parent-portal",{replace:true});
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  async function recover(e) {
    const email=e.currentTarget.form.elements.email.value.trim();
    if(!email) {setError("Enter your email address first.");return;}
    setBusy(true);setError("");
    try {
      const {error}=await requireSupabase().auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+"/account/password"});
      if(error)throw error;
      setNotice("If an account exists, check your email for a reset link.");
    } catch(e){setError(e.message);} finally {setBusy(false);}
  }
  return <main className="portal-login"><section><Link to="/" className="portal-login-brand">G <span>GEN Learning Academy</span></Link><p className="login-eyebrow">PARENT PORTAL</p><h1>A little closer to their learning.</h1><p>Sign in with the account provided by your academy.</p>{!configured && <p role="status">Setup pending. Add the Supabase URL and publishable key to .env.local.</p>}<form onSubmit={submit}><label>Email address<input name="email" type="email" autoComplete="username" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label>{error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}<button disabled={busy || !configured}>{busy ? "Please wait…":"Sign in to your portal"}</button><button type="button" className="login-secondary" disabled={busy || !configured} onClick={recover}>Forgot password?</button></form><p className="login-help">Need access? Contact your academy administrator.</p></section></main>;
}
function Password() {
  const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
  async function save(e){e.preventDefault();const form=e.currentTarget;setBusy(true);try{const {error}=await requireSupabase().auth.updateUser({password:new FormData(form).get("password")});if(error)throw error;form.reset();setMessage("Password updated.");}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  return <main className="portal-login"><section><h1>Set your password</h1><form onSubmit={save}><label>New password<input required name="password" type="password" autoComplete="new-password" minLength={12}/></label><button disabled={busy}>Save password</button></form><p role="status">{message}</p><Link to="/parent-portal">Open portal</Link></section></main>;
}
function Guard({children}) {const {session,ready}=useContext(Auth);return !ready ? <main className="portal-login">Checking your session…</main>:session ? <div key={session.user.id}>{children}</div>:<Navigate to="/login" replace/>;}
if (import.meta.env.PROD && "serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
    console.warn("Offline support is unavailable. Parent Portal still works online.");
  });
}
createRoot(document.getElementById("root")).render(<StrictMode><BrowserRouter><AuthProvider><InstallApp/><Routes>
  <Route path="/" element={<Navigate to="/parent-portal" replace/>}/>
  <Route path="/login" element={<Login/>}/>
  <Route path="/parent-portal" element={<Guard><ParentPortal/></Guard>}/>
  <Route path="/account/password" element={<Guard><Password/></Guard>}/>
  <Route path="/contact" element={<main className="portal-login"><section><h1>Contact your academy</h1><p>Use the contact number on your admission receipt to request access or account help.</p><Link to="/login">Return to sign in</Link></section></main>}/>
  <Route path="*" element={<Navigate to="/" replace/>}/>
</Routes></AuthProvider></BrowserRouter></StrictMode>);
