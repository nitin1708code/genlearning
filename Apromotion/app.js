const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { user: null, page: 'overview', contacts: [], audiences: [], campaigns: [], services: [], requests: [], templates: [], configured: false };
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = value => value ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)) : '—';
const audienceNames = ids => ids.map(id => state.audiences.find(a => a.id === id)?.name).filter(Boolean).join(', ') || 'No audience';

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
  const payload = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(payload?.error || `Request failed (${response.status})`); error.status = response.status; throw error; }
  return payload;
}
const post = (path, data) => api(path, { method: 'POST', body: JSON.stringify(data) });
const patch = (path, data) => api(path, { method: 'PATCH', body: JSON.stringify(data) });
const del = path => api(path, { method: 'DELETE' });

let toastTimer;
function toast(message, error = false) { const el = $('#toast'); el.textContent = message; el.style.background = error ? '#8c443a' : ''; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200); }
function showLogin() { state.user = null; $('#dashboardView').classList.add('hidden'); $('#loginView').classList.remove('hidden'); }
function showDashboard(email) { state.user = { email }; $('#profileEmail').textContent = email; $('#loginView').classList.add('hidden'); $('#dashboardView').classList.remove('hidden'); }

$('#togglePassword').addEventListener('click', () => { const input = $('#password'); const visible = input.type === 'password'; input.type = visible ? 'text' : 'password'; $('#togglePassword').textContent = visible ? 'Hide' : 'Show'; $('#togglePassword').setAttribute('aria-label', visible ? 'Hide password' : 'Show password'); });
$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault(); const button = $('.sign-in'); const error = $('#loginError'); error.textContent = ''; button.disabled = true; button.firstChild.textContent = 'Signing in…';
  try { const result = await post('/login', { email: $('#email').value.trim(), password: $('#password').value }); $('#password').value = ''; showDashboard(result.email); await loadWorkspace(); }
  catch (err) { error.textContent = err.message; }
  finally { button.disabled = false; button.firstChild.textContent = 'Sign in '; }
});
$('#logoutButton').addEventListener('click', async () => { await api('/logout', { method: 'POST' }).catch(() => {}); showLogin(); });
$('#profileButton').addEventListener('click', () => $('#logoutButton').click());

async function loadWorkspace() {
  try {
    const [data, config] = await Promise.all([api('/workspace'), api('/status')]);
    state.contacts = data.contacts || []; state.audiences = data.audiences || []; state.campaigns = data.campaigns || []; state.services = data.services || []; state.requests = data.requests || []; state.configured = !!config.whatsappConfigured;
    $('#connectionPill').classList.toggle('connected', state.configured); $('#connectionPill').innerHTML = `<i></i> WhatsApp ${state.configured ? 'connected' : 'not connected'}`;
    render();
  } catch (err) { if (err.status === 401) showLogin(); else toast(err.message, true); }
}

const pageDetails = {
  overview: ['Overview', 'A clear view of your audience and what is reaching them.'],
  campaigns: ['Campaigns', 'Create a WhatsApp campaign and keep track of its delivery.'],
  audiences: ['Audiences', 'Organize people into focused groups for relevant updates.'],
  contacts: ['Contacts', 'Manage your contacts and keep their consent status up to date.'],
  services: ['Services', 'Publish useful services and offers on your public Apromotion page.'],
  requests: ['Requests', 'Review what people are looking for and follow up with them.']
};
function header(title, subtitle, action = '') { return `<div class="page-title-row"><div><p class="eyebrow">YOUR GROWTH WORKSPACE</p><h1>${title}</h1><p class="muted">${subtitle}</p></div><div class="title-actions">${action}</div></div>`; }
function render() {
  const [title, subtitle] = pageDetails[state.page]; $('#crumb').textContent = title;
  $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.page === state.page));
  if (state.page === 'overview') renderOverview(); else if (state.page === 'campaigns') renderCampaigns(); else if (state.page === 'audiences') renderAudiences(); else if (state.page === 'services') renderServices(); else if (state.page === 'requests') renderRequests(); else renderContacts();
}
$$('.nav-item').forEach(button => button.addEventListener('click', () => { state.page = button.dataset.page; render(); }));

function renderOverview() {
  const sent = state.campaigns.reduce((sum, campaign) => sum + (campaign.sentCount || 0), 0);
  const eligible = state.contacts.filter(contact => contact.optedIn).length;
  const active = state.campaigns.filter(c => ['submitted', 'partial'].includes((c.status || '').toLowerCase())).length;
  const recent = [...state.campaigns].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  $('#pageContent').innerHTML = `${header('Overview', 'A clear view of your audience and what is reaching them.', '<button class="primary-btn" data-action="new-campaign">＋ &nbsp; New campaign</button>')}
    <div class="stats-grid">
      <article class="stat-card"><div class="stat-head">Total contacts <span class="stat-icon">♙</span></div><div class="stat-value">${state.contacts.length}</div><div class="stat-note">Across all your audiences</div></article>
      <article class="stat-card"><div class="stat-head">Opted-in contacts <span class="stat-icon">✓</span></div><div class="stat-value">${eligible}</div><div class="stat-note">Eligible for promotional updates</div></article>
      <article class="stat-card"><div class="stat-head">Audiences <span class="stat-icon">◉</span></div><div class="stat-value">${state.audiences.length}</div><div class="stat-note">Focused groups you can reach</div></article>
      <article class="stat-card"><div class="stat-head">Campaigns sent <span class="stat-icon">↗</span></div><div class="stat-value">${active}</div><div class="stat-note">${sent} recipient${sent === 1 ? '' : 's'} submitted to WhatsApp</div></article>
    </div>
    <div class="overview-grid"><section class="panel"><div class="panel-heading"><h2>Recent campaigns</h2><button class="small-action" data-page="campaigns">All campaigns →</button></div>
      ${recent.length ? `<div class="campaign-list">${recent.map(campaignRow).join('')}</div>` : `<div class="empty-state"><b>Your campaign history starts here</b><p>When you send your first campaign, its delivery status will appear here.</p></div>`}</section>
      <section class="panel quick-card"><h2>Quick actions</h2><p>Keep things moving with a few simple next steps.</p><button class="quick-action" data-action="add-contact"><span>＋</span>Add a contact</button><button class="quick-action" data-action="new-audience"><span>◉</span>Create an audience</button><button class="quick-action" data-action="new-campaign"><span>↗</span>Start a campaign</button><button class="quick-action" data-page="services"><span>✳</span>Publish a service</button><button class="quick-action" data-page="requests"><span>↙</span>View requests (${state.requests.filter(r => r.status === 'New').length} new)</button></section></div>`;
  bindContentActions();
}
function campaignRow(campaign) { const status = ['submitted', 'partial'].includes((campaign.status || '').toLowerCase()) ? 'Submitted' : ['Failed', 'Interrupted', 'Sending'].includes(campaign.status) ? campaign.status : 'Draft'; return `<div class="campaign-row"><span class="campaign-name">${escapeHtml(campaign.name)}</span><span class="campaign-date">${fmtDate(campaign.createdAt)}</span><span class="campaign-count">${campaign.sentCount || 0} submitted</span><span class="status ${status.toLowerCase()}">${status}</span></div>`; }

function renderContacts() {
  $('#pageContent').innerHTML = `${header('Contacts', 'Add people who have agreed to receive updates from you.', '<button class="secondary-btn" data-action="import-contacts">Import CSV</button><button class="primary-btn" data-action="add-contact">＋ &nbsp; Add contact</button>')}
    <div class="toolbar"><input id="contactSearch" class="field search-field" type="search" placeholder="Search contacts" aria-label="Search contacts" /><select id="contactAudienceFilter" class="field select-field"><option value="">All audiences</option>${state.audiences.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('')}</select><select id="contactConsentFilter" class="field select-field"><option value="">All consent statuses</option><option value="yes">Opted in</option><option value="no">Not opted in</option></select></div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>CONTACT</th><th>PHONE</th><th>AUDIENCE</th><th>WHATSAPP CONSENT</th><th></th></tr></thead><tbody id="contactRows">${contactRows(state.contacts)}</tbody></table></div>`;
  bindContentActions(); $('#contactSearch').addEventListener('input', filterContacts); $('#contactAudienceFilter').addEventListener('change', filterContacts); $('#contactConsentFilter').addEventListener('change', filterContacts);
}
function contactRows(contacts) { return contacts.length ? contacts.map(contact => `<tr><td class="table-name">${escapeHtml(contact.name)}</td><td>${escapeHtml(contact.phone)}</td><td>${escapeHtml(audienceNames(contact.audienceIds || []))}</td><td><span class="contact-status ${contact.optedIn ? '' : 'no'}">${contact.optedIn ? 'Opted in' : 'Not opted in'}</span></td><td><button class="row-action" data-action="delete-contact" data-id="${escapeHtml(contact.id)}">Remove</button></td></tr>`).join('') : `<tr><td colspan="5"><div class="empty-state"><b>No contacts yet</b><p>Add a contact or import a CSV to start building your audience.</p></div></td></tr>`; }
function filterContacts() { const q = $('#contactSearch').value.toLowerCase(); const audience = $('#contactAudienceFilter').value; const consent = $('#contactConsentFilter').value; const filtered = state.contacts.filter(c => (!q || `${c.name} ${c.phone}`.toLowerCase().includes(q)) && (!audience || c.audienceIds?.includes(audience)) && (!consent || (consent === 'yes') === !!c.optedIn)); $('#contactRows').innerHTML = contactRows(filtered); bindContentActions(); }

function renderAudiences() {
  $('#pageContent').innerHTML = `${header('Audiences', 'Organize people into focused groups for relevant updates.', '<button class="primary-btn" data-action="new-audience">＋ &nbsp; New audience</button>')}
    ${state.audiences.length ? `<div class="audience-grid">${state.audiences.map((audience, i) => { const count = state.contacts.filter(c => c.audienceIds?.includes(audience.id)).length; return `<article class="audience-card"><div class="audience-card-top"><span class="audience-symbol">${['♞', '✳', '⌂', '◉'][i % 4]}</span><button class="row-action" data-action="delete-audience" data-id="${escapeHtml(audience.id)}">Remove</button></div><h2>${escapeHtml(audience.name)}</h2><p>${escapeHtml(audience.description || 'A focused group for your updates.')}</p><div class="audience-card-foot"><span>${count} contact${count === 1 ? '' : 's'}</span><span>${count ? 'Ready to reach' : 'Add contacts →'}</span></div></article>`; }).join('')}</div>` : `<section class="panel empty-state" style="margin-top:20px"><b>Start with a clear audience</b><p>Create groups such as Chess learners, Parents, or Local businesses.</p><button class="primary-btn" style="margin-top:15px" data-action="new-audience">Create your first audience</button></section>`}`;
  bindContentActions();
}

async function renderCampaigns() {
  $('#pageContent').innerHTML = `${header('Campaigns', 'Create a WhatsApp campaign and keep track of its delivery.', '<button class="primary-btn" data-action="new-campaign">＋ &nbsp; New campaign</button>')}
  <div class="table-wrap"><table class="data-table"><thead><tr><th>CAMPAIGN</th><th>CREATED</th><th>AUDIENCE</th><th>STATUS</th><th>SUBMITTED</th></tr></thead><tbody>${state.campaigns.length ? [...state.campaigns].sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt)).map(c => `<tr><td class="table-name">${escapeHtml(c.name)}</td><td>${fmtDate(c.createdAt)}</td><td>${escapeHtml(c.audienceNames?.join(', ') || '—')}</td><td><span class="status ${(c.status || 'draft').toLowerCase()}">${escapeHtml(c.status || 'Draft')}</span></td><td>${c.sentCount || 0}</td></tr>`).join('') : `<tr><td colspan="5"><div class="empty-state"><b>No campaigns yet</b><p>Save your first campaign draft here.</p></div></td></tr>`}</tbody></table></div>`;
  bindContentActions();
}

function renderServices() {
  $('#pageContent').innerHTML = `${header('Services', 'Manage the services and offers people can discover on your public Apromotion page.', '<a class="secondary-btn" href="/services.html" target="_blank" rel="noopener">View public page ↗</a><button class="primary-btn" data-action="new-service">＋ &nbsp; Add service</button>')}
    ${state.services.length ? `<div class="service-admin-grid">${state.services.map(service => `<article class="service-admin-card"><div class="service-card-heading"><span class="service-category">${escapeHtml(service.category)}</span><span class="status ${service.published ? '' : 'draft'}">${service.published ? 'Published' : 'Hidden'}</span></div><h2>${escapeHtml(service.name)}</h2><p>${escapeHtml(service.description)}</p><div class="service-card-actions"><button class="row-action" data-action="toggle-service" data-id="${escapeHtml(service.id)}" data-published="${service.published}">${service.published ? 'Hide listing' : 'Publish listing'}</button><button class="row-action" data-action="delete-service" data-id="${escapeHtml(service.id)}">Remove</button></div></article>`).join('')}</div>` : `<section class="panel empty-state" style="margin-top:20px"><b>List your first service or offer</b><p>Published listings will appear on the public Apromotion page for people to discover.</p><button class="primary-btn" style="margin-top:15px" data-action="new-service">Add your first service</button></section>`}`;
  bindContentActions();
}
function renderRequests() {
  const incoming = [...state.requests].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  $('#pageContent').innerHTML = `${header('Requests', 'See what people need and follow up with a useful solution.', '')}
    <div class="table-wrap"><table class="data-table request-table"><thead><tr><th>WHAT THEY NEED</th><th>FROM</th><th>WHATSAPP</th><th>RECEIVED</th><th>STATUS</th><th></th></tr></thead><tbody>${incoming.length ? incoming.map(item => `<tr><td class="request-details-cell" title="${escapeHtml(item.details)}">${escapeHtml(item.details)}</td><td class="table-name">${escapeHtml(item.name)}</td><td><a class="phone-link" href="https://wa.me/${escapeHtml(item.phone.replace('+', ''))}" target="_blank" rel="noopener">${escapeHtml(item.phone)} ↗</a></td><td>${fmtDate(item.createdAt)}</td><td><select class="field request-status" data-request-id="${escapeHtml(item.id)}" aria-label="Update request status"><option ${item.status === 'New' ? 'selected' : ''}>New</option><option ${item.status === 'In progress' ? 'selected' : ''}>In progress</option><option ${item.status === 'Resolved' ? 'selected' : ''}>Resolved</option></select></td><td><button class="row-action" data-action="add-request-contact" data-name="${escapeHtml(item.name)}" data-phone="${escapeHtml(item.phone)}">Add contact</button></td></tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><b>No requests yet</b><p>When someone shares what they need on the public page, it will show up here.</p></div></td></tr>`}</tbody></table></div>`;
  bindContentActions(); $$('.request-status').forEach(select => select.addEventListener('change', async () => { try { await patch(`/requests/${encodeURIComponent(select.dataset.requestId)}`, { status: select.value }); await loadWorkspace(); toast('Request updated.'); } catch (err) { toast(err.message, true); } }));
}
function audienceCheckboxes(selected = []) { return state.audiences.map(a => `<label class="audience-check"><input type="checkbox" name="audienceIds" value="${escapeHtml(a.id)}" ${selected.includes(a.id) ? 'checked' : ''}/> ${escapeHtml(a.name)} <span class="helper-text">(${state.contacts.filter(c => c.audienceIds?.includes(a.id) && c.optedIn).length} opted in)</span></label>`).join(''); }
function bindContentActions() {
  $$('[data-page]').forEach(el => el.addEventListener('click', () => { state.page = el.dataset.page; render(); }));
  $$('[data-action]').forEach(el => el.addEventListener('click', () => {
    const { action, id } = el.dataset;
    if (action === 'new-audience') showAudienceModal(); if (action === 'add-contact') showContactModal(); if (action === 'new-campaign') showCampaignForm(); if (action === 'import-contacts') showImportModal(); if (action === 'new-service') showServiceModal();
    if (action === 'delete-contact') removeContact(id); if (action === 'delete-audience') removeAudience(id); if (action === 'toggle-service') toggleService(id, el.dataset.published === 'true'); if (action === 'delete-service') removeService(id); if (action === 'add-request-contact') showContactModal({ name: el.dataset.name, phone: el.dataset.phone });
  }));
}

function openModal(html) { $('#modalContent').innerHTML = html; $('#modal').showModal(); }
function showServiceModal() {
  openModal(`<h2>Publish a service</h2><p class="modal-intro">Share a product or service people can discover on your public page.</p><div class="form-row"><label for="serviceName">Service or offer name</label><input class="field" id="serviceName" maxlength="100" placeholder="e.g. Online chess coaching" required /></div><div class="form-row"><label for="serviceCategory">Category</label><input class="field" id="serviceCategory" maxlength="50" placeholder="e.g. Learning, Home services, Business" /></div><div class="form-row"><label for="serviceDescription">What does it help with?</label><textarea class="field" id="serviceDescription" maxlength="500" placeholder="Describe the service and who it’s useful for…" required></textarea></div><div class="form-actions"><button class="secondary-btn" value="cancel">Cancel</button><button type="button" class="primary-btn" id="saveService">Publish service</button></div>`);
  $('#saveService').addEventListener('click', async event => { event.preventDefault(); try { await post('/services', { name: $('#serviceName').value.trim(), category: $('#serviceCategory').value.trim(), description: $('#serviceDescription').value.trim() }); $('#modal').close(); await loadWorkspace(); state.page = 'services'; render(); toast('Service published on your public page.'); } catch (err) { toast(err.message, true); } });
}
async function toggleService(id, published) { try { await patch(`/services/${encodeURIComponent(id)}`, { published: !published }); await loadWorkspace(); toast(published ? 'Listing hidden.' : 'Listing published.'); } catch (err) { toast(err.message, true); } }
async function removeService(id) { if (!confirm('Remove this service listing?')) return; try { await del(`/services/${encodeURIComponent(id)}`); await loadWorkspace(); toast('Listing removed.'); } catch (err) { toast(err.message, true); } }
function showAudienceModal() {
  openModal(`<h2>Create an audience</h2><p class="modal-intro">Give this group a name that makes it easy to target the right people.</p><div class="form-row"><label for="audienceName">Audience name</label><input class="field" id="audienceName" maxlength="60" placeholder="e.g. Chess learners" required /></div><div class="form-row"><label for="audienceDescription">Description <span class="helper-text">Optional</span></label><input class="field" id="audienceDescription" maxlength="140" placeholder="Who is this group for?" /></div><div class="form-actions"><button class="secondary-btn" value="cancel">Cancel</button><button type="button" class="primary-btn" id="saveAudience">Create audience</button></div>`);
  $('#saveAudience').addEventListener('click', async e => { e.preventDefault(); const name = $('#audienceName').value.trim(); if (!name) return; try { await post('/audiences', { name, description: $('#audienceDescription').value.trim() }); $('#modal').close(); await loadWorkspace(); toast('Audience created.'); } catch (err) { toast(err.message, true); } });
}
function showContactModal(prefill = null) {
  openModal(`<h2>Add a contact</h2><p class="modal-intro">Only message people who have given permission to receive WhatsApp updates.</p><div class="form-row"><label for="contactName">Name</label><input class="field" id="contactName" maxlength="100" placeholder="Full name" required /></div><div class="form-row"><label for="contactPhone">WhatsApp number</label><input class="field" id="contactPhone" inputmode="tel" placeholder="Country code + number" required /><span class="helper-text">Use international format, e.g. +919876543210.</span></div><div class="form-row"><label for="contactAudiences">Audience</label><select class="field" id="contactAudiences" multiple size="${Math.max(1, Math.min(4, state.audiences.length))}">${state.audiences.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('')}</select><span class="helper-text">Hold Ctrl (Windows) or Command (Mac) to choose multiple.</span></div><label class="audience-check"><input type="checkbox" id="contactOptIn" /> This person agreed to receive WhatsApp updates.</label><div class="form-row" style="margin-top:12px"><label for="consentSource">Consent source <span class="helper-text">Required when opted in</span></label><input class="field" id="consentSource" maxlength="100" placeholder="e.g. Website sign-up form, 5 Dec 2026" /></div><div class="form-actions"><button class="secondary-btn" value="cancel">Cancel</button><button type="button" class="primary-btn" id="saveContact">Add contact</button></div>`);
  if (prefill) { $('#contactName').value = prefill.name || ''; $('#contactPhone').value = prefill.phone || ''; }
  $('#saveContact').addEventListener('click', async e => { e.preventDefault(); const data = { name: $('#contactName').value.trim(), phone: $('#contactPhone').value.trim(), audienceIds: [...$('#contactAudiences').selectedOptions].map(o => o.value), optedIn: $('#contactOptIn').checked, consentSource: $('#consentSource').value.trim() }; try { await post('/contacts', data); $('#modal').close(); await loadWorkspace(); toast('Contact added.'); } catch (err) { toast(err.message, true); } });
}
function showImportModal() {
  openModal(`<h2>Import contacts</h2><p class="modal-intro">Upload a CSV with columns: name, phone, opted_in, consent_source, audiences. For audiences, use names separated by |. You are responsible for importing numbers that agreed to receive updates.</p><div class="form-row"><label for="csvAudience">Add imported contacts to audience</label><select class="field" id="csvAudience"><option value="">No default audience</option>${state.audiences.map(a => `<option value="${escapeHtml(a.name)}">${escapeHtml(a.name)}</option>`).join('')}</select></div><div class="form-row"><label for="csvFile">CSV file</label><input class="field" id="csvFile" type="file" accept=".csv,text/csv" /></div><div class="form-actions"><button class="secondary-btn" value="cancel">Cancel</button><button type="button" class="primary-btn" id="importCsv">Import contacts</button></div>`);
  $('#importCsv').addEventListener('click', async e => { e.preventDefault(); const file = $('#csvFile').files[0]; if (!file) return toast('Choose a CSV file first.', true); try { const text = await file.text(); const result = await post('/contacts/import', { csv: text, defaultAudience: $('#csvAudience').value }); $('#modal').close(); await loadWorkspace(); toast(`${result.imported} contact${result.imported === 1 ? '' : 's'} imported${result.skipped ? `, ${result.skipped} skipped` : ''}.`); } catch (err) { toast(err.message, true); } });
}
async function removeContact(id) { if (!confirm('Remove this contact?')) return; try { await del(`/contacts/${encodeURIComponent(id)}`); await loadWorkspace(); toast('Contact removed.'); } catch (err) { toast(err.message, true); } }
async function removeAudience(id) { if (!confirm('Remove this audience? Contacts will remain, but this group will be removed.')) return; try { await del(`/audiences/${encodeURIComponent(id)}`); await loadWorkspace(); toast('Audience removed.'); } catch (err) { toast(err.message, true); } }

async function showCampaignForm() {
  state.page = 'campaigns'; render();
  const content = $('#pageContent');
  content.innerHTML = `${header('New campaign', 'Choose an approved WhatsApp template and the opted-in audience to receive it.', '')}
    <form id="campaignForm"><div class="campaign-form-grid"><section class="panel form-panel"><h2>Campaign details</h2><div class="form-row"><label for="campaignName">Campaign name</label><input class="field" id="campaignName" maxlength="100" placeholder="e.g. Weekend chess class" required /></div>
      <div class="form-row"><label for="campaignTemplate">Approved WhatsApp template</label><select class="field" id="campaignTemplate" required><option value="">Loading approved templates…</option></select><span class="helper-text">Promotional messages sent outside a customer support window must use an approved WhatsApp template.</span></div>
      <div id="templatePreview" class="campaign-preview">Choose an approved template to preview its message.</div>
      <div class="form-row" style="margin-top:16px"><label for="templateVariables">Template variables <span class="helper-text">Optional · one value per line, in order</span></label><textarea class="field" id="templateVariables" placeholder="Example value for {{1}}&#10;Example value for {{2}}"></textarea></div>
      <div class="form-row"><label for="campaignMessage">Internal note <span class="helper-text">This is not sent to contacts</span></label><textarea class="field" id="campaignMessage" placeholder="A short note to help you remember the goal of this campaign."></textarea></div>
      </section><section class="panel form-panel"><h2>Who should receive it?</h2><div class="audience-checks">${audienceCheckboxes()}</div>
      <div class="campaign-notice"><b>Consent & delivery</b><br />Only opted-in contacts in selected audiences will be submitted. WhatsApp confirms delivery asynchronously; submitted is not the same as delivered.</div>
      <div class="form-row" style="margin-top:16px"><label class="audience-check"><input type="checkbox" id="confirmConsent" required /> I confirm these people opted in to receive this type of message.</label></div>
      <div class="form-actions"><button class="secondary-btn" type="button" id="saveDraft">Save draft</button><button class="primary-btn" type="submit">${state.configured ? 'Review & send' : 'Save campaign'}</button></div></section></div></form>`;
  const templateSelect = $('#campaignTemplate');
  try { const result = await api('/whatsapp/templates'); state.templates = result.templates || []; templateSelect.innerHTML = `<option value="">Select an approved template</option>${state.templates.map(t => `<option value="${escapeHtml(t.name)}" data-language="${escapeHtml(t.language)}">${escapeHtml(t.name)} · ${escapeHtml(t.language)}</option>`).join('')}`; if (!state.configured) templateSelect.innerHTML = '<option value="">Connect WhatsApp to load approved templates</option>'; }
  catch { templateSelect.innerHTML = '<option value="">WhatsApp API not configured</option>'; }
  templateSelect.addEventListener('change', () => { const t = state.templates.find(item => item.name === templateSelect.value); const preview = $('#templatePreview'); preview.textContent = t ? (t.body || 'Template selected; preview is unavailable.') : 'Choose an approved template to preview its message.'; });
  $('#saveDraft').addEventListener('click', () => submitCampaign(false)); $('#campaignForm').addEventListener('submit', e => { e.preventDefault(); submitCampaign(state.configured); });
}
async function submitCampaign(send) {
  const name = $('#campaignName').value.trim(); const audienceIds = $$('input[name="audienceIds"]:checked').map(x => x.value); const template = state.templates.find(t => t.name === $('#campaignTemplate').value);
  if (!name) return toast('Add a campaign name.', true); if (!audienceIds.length) return toast('Choose at least one audience.', true);
  if (send && (!template || !$('#confirmConsent').checked)) return toast('Choose a template and confirm consent before sending.', true);
  const eligible = state.contacts.filter(c => c.optedIn && c.audienceIds?.some(id => audienceIds.includes(id)));
  if (send && !eligible.length) return toast('These audiences have no opted-in contacts yet.', true);
  if (send && !confirm(`Submit “${name}” to ${eligible.length} opted-in contact${eligible.length === 1 ? '' : 's'} via WhatsApp?`)) return;
  const variables = $('#templateVariables').value.split('\n').map(x => x.trim()).filter(Boolean);
  try { const result = await post('/campaigns', { name, audienceIds, templateName: template?.name || '', templateLanguage: template?.language || '', variables, internalNote: $('#campaignMessage').value.trim(), confirmedConsent: $('#confirmConsent')?.checked === true, send }); await $('#modal').close?.(); await loadWorkspace(); state.page = 'campaigns'; render(); toast(result.message || (send ? `${result.sentCount} messages submitted to WhatsApp.` : 'Campaign draft saved.')); }
  catch (err) { toast(err.message, true); }
}

(async function init() { try { const session = await api('/session'); if (session.authenticated) { showDashboard(session.email); await loadWorkspace(); } else showLogin(); } catch { showLogin(); $('#loginError').textContent = 'Apromotion server is not running. Start the server to sign in.'; } })();
setInterval(() => { if (state.user && ['overview', 'campaigns'].includes(state.page) && !$('#modal').open && state.campaigns.some(c => c.status === 'Sending')) loadWorkspace(); }, 7000);
