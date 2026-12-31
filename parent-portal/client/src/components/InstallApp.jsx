import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

export default function InstallApp() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const updateMode = () => setInstalled(displayMode.matches || navigator.standalone === true);
    const available = (event) => { event.preventDefault(); setPrompt(event); };
    const completed = () => { setInstalled(true); setPrompt(null); setInstructions(false); };
    const networkChanged = () => setOffline(!navigator.onLine);
    updateMode();
    displayMode.addEventListener("change", updateMode);
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", completed);
    window.addEventListener("online", networkChanged);
    window.addEventListener("offline", networkChanged);
    return () => {
      displayMode.removeEventListener("change", updateMode);
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", completed);
      window.removeEventListener("online", networkChanged);
      window.removeEventListener("offline", networkChanged);
    };
  }, []);

  async function install() {
    setError("");
    if (!prompt) { setInstructions(!instructions); return; }
    setBusy(true);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") { setInstalled(true); setInstructions(false); }
    } catch {
      setError("The install window could not open. Use your browser's install menu.");
      setInstructions(true);
    } finally { setPrompt(null); setBusy(false); }
  }

  if (installed && !offline) return null;
  return <aside className="pwa-controls" aria-label="App installation">
    <div className="pwa-toolbar">
      {offline && <p role="status">You’re offline. Connect to the internet to sign in, load queries or send replies.</p>}
      {!installed && <button type="button" className="pwa-install" onClick={install} disabled={busy} aria-expanded={instructions} aria-controls="install-instructions"><Download size={16} aria-hidden="true"/>{busy ? "Opening…" : "Install app"}</button>}
    </div>
    {instructions && !installed && <section id="install-instructions" className="pwa-instructions" aria-label="How to install Parent Portal">
      <button type="button" className="pwa-close" onClick={() => setInstructions(false)} aria-label="Close installation instructions"><X size={18}/></button>
      <h2>Keep your academy close</h2>
      <p>Install Parent Portal for quick access from your home screen. Your existing login works in the app.</p>
      <ul>
        <li><strong>Android:</strong> Open in Chrome, then use the ⋮ menu → Install app or Add to Home screen.</li>
        <li><strong>iPhone / iPad:</strong> Open in Safari, tap Share → Add to Home Screen → Add.</li>
        <li><strong>Computer:</strong> Open in Chrome or Edge and use the install icon in the address bar or browser menu.</li>
      </ul>
      <p>You can also keep using the website. An internet connection is required for account and student information.</p>
      {error && <p role="alert">{error}</p>}
    </section>}
  </aside>;
}
