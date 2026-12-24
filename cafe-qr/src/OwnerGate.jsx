import React, { useEffect, useState } from 'react';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const sessionKey = 'cafe-owner-session';

export default function OwnerGate({ children }) {
  const [session, setSession] = useState(() => { try { return JSON.parse(sessionStorage.getItem(sessionKey)); } catch { return null; } });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!session || !url || !key) { setChecked(true); return; }
    fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${session.access_token}` } })
      .then(async response => {
        if (response.ok) return;
        if (!session.refresh_token) throw new Error('Session expired');
        const refresh = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
        if (!refresh.ok) throw new Error('Session expired');
        const renewed = await refresh.json();
        const next = { ...session, access_token: renewed.access_token, refresh_token: renewed.refresh_token };
        sessionStorage.setItem(sessionKey, JSON.stringify(next)); setSession(next);
      })
      .then(() => setChecked(true))
      .catch(() => { sessionStorage.removeItem(sessionKey); setSession(null); setChecked(true); });
  }, [session?.access_token]);
  async function login(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
        method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok || !result.access_token) throw new Error('Invalid email or password.');
      const cafeResponse = await fetch(`${url}/rest/v1/cafes?select=id,name,slug&owner_id=eq.${result.user.id}&limit=1`, {
        headers: { apikey: key, Authorization: `Bearer ${result.access_token}` },
      });
      const cafes = await cafeResponse.json();
      if (!cafeResponse.ok || !cafes.length) throw new Error('No café is assigned to this account. Contact the administrator.');
      const next = { access_token: result.access_token, refresh_token: result.refresh_token, cafe: cafes[0] };
      sessionStorage.setItem(sessionKey, JSON.stringify(next)); setSession(next);
    } catch (failure) { setError(failure.message || 'Sign-in failed.'); }
    finally { setBusy(false); }
  }
  if (!url || !key) return <main className="owner-gate"><h1>Owner access is being configured</h1><p>Supabase connection is required before the owner dashboard can open.</p></main>;
  if (!checked) return <main className="owner-gate"><p>Checking account…</p></main>;
  if (session) return <>{children}<button className="owner-logout" onClick={() => { sessionStorage.removeItem(sessionKey); setSession(null); }}>Sign out</button></>;
  return <main className="owner-gate"><form onSubmit={login}><span className="eyebrow">CAFÉ STUDIO</span><h1>Welcome back.</h1><p>Sign in with the owner account assigned by the administrator.</p><label className="field">Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)} /></label><label className="field">Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)} /></label>{error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form></main>;
}
