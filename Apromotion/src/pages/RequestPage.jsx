import React, { useEffect, useState } from 'react';
import PageShell from '../components/PageShell.jsx';
import Icon from '../components/Icon.jsx';

export default function RequestPage() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const [details, setDetails] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const interest = params.get('interest') || params.get('service');
    if (interest) setDetails(`I’d like to know more about ${interest}. `);
  }, []);

  async function submitRequest(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSending(true); setError(false); setMessage('');
    const payload = { name: form.elements.name.value.trim(), phone: form.elements.phone.value.trim(), details: form.elements.details.value.trim() };
    try {
      const response = await fetch('/api/public/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'We couldn’t send your request. Please try again.');
      form.reset(); setDetails(''); setMessage('Thank you. Your request is with us, and we’ll follow up with you.');
    } catch (err) { setError(true); setMessage(err.message || 'We couldn’t reach Apromotion. Please try again shortly.'); }
    finally { setSending(false); }
  }

  return <PageShell active="request"><section className="request-page"><div className="request-intro"><span className="eyebrow">LET’S FIND A SOLUTION</span><h1>What do you<br /><em>need help with?</em></h1><p>Tell us what you’re looking for. Our team will review your request and get back to you.</p><div className="request-assurances"><div><span><Icon name="message" /></span><p><b>One clear request</b><small>Tell us about the service or problem.</small></p></div><div><span><Icon name="shield" /></span><p><b>Your details stay private</b><small>We use them to follow up on your request.</small></p></div><div><span><Icon name="users" /></span><p><b>A real follow-up</b><small>Our team reviews every request.</small></p></div></div></div><form className="request-form" onSubmit={submitRequest}><div className="form-heading"><span className="form-heading-icon"><Icon name="chat" size={21} /></span><div><h2>Share a request</h2><p>We’ll use these details to follow up with you.</p></div></div><label htmlFor="request-name">Your name</label><input id="request-name" name="name" maxLength="100" placeholder="How should we address you?" autoComplete="name" required /><label htmlFor="request-phone">WhatsApp number</label><input id="request-phone" name="phone" type="tel" inputMode="tel" placeholder="+91 98765 43210" autoComplete="tel" required /><small className="field-hint">Include your country code so we can reach you.</small><label htmlFor="request-details">What are you looking for?</label><textarea id="request-details" name="details" maxLength="1500" minLength="8" placeholder="Tell us what you need or what problem you want solved…" value={details} onChange={event => setDetails(event.target.value)} required></textarea><button className="button button-primary submit-button" type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send your request'} <Icon name="arrow" size={18} /></button>{message && <p className={`form-message${error ? ' form-message-error' : ''}`} role="status">{message}</p>}<p className="request-privacy"><Icon name="lock" size={14} /> Your details are only used to respond to this request.</p></form></section></PageShell>;
}
