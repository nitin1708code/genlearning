const escapeText = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function loadServices() {
  const host = document.querySelector('#publicServices');
  if (!host) return;
  try {
    const response = await fetch('/api/public/services'); const data = await response.json();
    const services = data.services || []; document.querySelector('#listingCount').textContent = services.length ? `${services.length} available` : '';
    host.innerHTML = services.length ? services.map(service => `<article class="public-service-card"><span class="service-category">${escapeText(service.category || 'Service')}</span><h3>${escapeText(service.name)}</h3><p>${escapeText(service.description)}</p><a href="#request" data-service="${escapeText(service.name)}">Ask about this service →</a></article>`).join('') : `<div class="public-empty"><span>✳</span><b>New services are on the way</b><p>Tell us what you need below. We’ll help you find the right solution.</p></div>`;
    host.querySelectorAll('[data-service]').forEach(link => link.addEventListener('click', event => { const details = document.querySelector('#requestDetails'); if (details) { event.preventDefault(); details.value = `I’d like to know more about ${link.dataset.service}. `; details.focus(); } else { event.preventDefault(); const requestUrl = new URL('/request.html', window.location.origin); requestUrl.searchParams.set('service', link.dataset.service); window.location.assign(requestUrl); } }));
  } catch { host.innerHTML = '<div class="public-empty"><span>✳</span><b>We’re preparing the service list</b><p>You can still share what you need using the form below.</p></div>'; }
}
document.querySelector('#requestForm')?.addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('button[type="submit"]'); const message = document.querySelector('#requestMessage'); message.textContent = ''; message.classList.remove('error'); button.disabled = true; button.firstChild.textContent = 'Sending… ';
  const details = { name: form.elements.name.value.trim(), phone: form.elements.phone.value.trim(), details: form.elements.details.value.trim() };
  try { const response = await fetch('/api/public/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(details) }); const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || 'Could not send your request.'); form.reset(); message.textContent = 'Thanks — your request is with us. We’ll follow up with you.'; }
  catch (error) { message.textContent = error.message; message.classList.add('error'); }
  finally { button.disabled = false; button.firstChild.textContent = 'Send your request '; }
});
loadServices();
const requestedService = new URLSearchParams(window.location.search).get('service');
const requestDetails = document.querySelector('#requestDetails');
if (requestedService && requestDetails) requestDetails.value = `I’d like to know more about ${requestedService}. `;
