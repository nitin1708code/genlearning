import http from 'node:http';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scrypt = promisify(scryptCallback);
const root = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(root, '.env');
try {
  const contents = await readFile(envFile, 'utf8');
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch {}

const PORT = Number(process.env.PORT || 4177);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
const DB_FILE = path.join(DATA_DIR, 'workspace.json');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const COOKIE_SECURE = process.env.COOKIE_SECURE !== 'false';
const sessions = new Map();
const loginAttempts = new Map();
const bodyLimit = 8 * 1024 * 1024;
let db = { audiences: [], contacts: [], campaigns: [], services: [], requests: [] };
let writeQueue = Promise.resolve();

if (!ADMIN_EMAIL || ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD === 'change-this-to-a-long-random-password') {
  console.error('Set ADMIN_EMAIL and a unique ADMIN_PASSWORD (at least 12 characters) in Apromotion/.env before starting.');
  process.exit(1);
}
try { db = { ...db, ...JSON.parse(await readFile(DB_FILE, 'utf8')) }; for (const campaign of db.campaigns) if (campaign.status === 'Sending') campaign.status = 'Interrupted'; }
catch { await mkdir(DATA_DIR, { recursive: true }); }
function persist() { writeQueue = writeQueue.then(async () => { await mkdir(DATA_DIR, { recursive: true }); await writeFile(DB_FILE, JSON.stringify(db, null, 2), { mode: 0o600 }); }); return writeQueue; }

const sendJson = (res, code, data, extraHeaders = {}) => { if (code === 204) { res.writeHead(204, { 'Cache-Control': 'no-store', ...extraHeaders }); return res.end(); } const body = JSON.stringify(data); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders }); res.end(body); };
const cookie = (token, maxAge) => `apromotion_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${COOKIE_SECURE ? '; Secure' : ''}`;
function sessionFor(req) { const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('apromotion_session='))?.slice('apromotion_session='.length); const session = token && sessions.get(token); if (session && session.expiresAt > Date.now()) return { token, ...session }; if (token) sessions.delete(token); return null; }
function requireSession(req, res) { const session = sessionFor(req); if (!session) { sendJson(res, 401, { error: 'Your session expired. Please sign in again.' }); return null; } session.expiresAt = Date.now() + 8 * 60 * 60 * 1000; return session; }
function readBody(req) { return new Promise((resolve, reject) => { let raw = ''; req.on('data', chunk => { raw += chunk; if (raw.length > bodyLimit) { reject(Object.assign(new Error('Request is too large.'), { status: 413 })); req.destroy(); } }); req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(Object.assign(new Error('Invalid request data.'), { status: 400 })); } }); req.on('error', reject); }); }
const id = () => randomBytes(12).toString('hex');
const normalizePhone = value => String(value || '').replace(/[\s().-]/g, '');
const validPhone = value => /^\+[1-9]\d{7,14}$/.test(value);
function audienceName(ids) { return ids.map(aid => db.audiences.find(a => a.id === aid)?.name).filter(Boolean); }
function publicWorkspace() { return { contacts: db.contacts.map(c => ({ ...c, audienceNames: audienceName(c.audienceIds || []) })), audiences: db.audiences, campaigns: db.campaigns, services: db.services, requests: db.requests }; }
function csvRows(input) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < input.length; i++) { const ch = input[i]; if (ch === '"' && quoted && input[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = !quoted; else if (ch === ',' && !quoted) { row.push(cell); cell = ''; } else if ((ch === '\n' || ch === '\r') && !quoted) { if (ch === '\r' && input[i + 1] === '\n') i++; row.push(cell); if (row.some(x => x.trim())) rows.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map(h => h.trim().toLowerCase()); return rows.map(values => Object.fromEntries(headers.map((h, i) => [h, values[i]?.trim() || ''])));
}
async function processCampaign(campaignId) {
  const campaign = db.campaigns.find(c => c.id === campaignId); if (!campaign) return;
  const recipients = db.contacts.filter(c => c.optedIn && c.consentSource && c.audienceIds?.some(aid => campaign.audienceIds.includes(aid)));
  for (let start = 0; start < recipients.length; start += 5) {
    const batch = await Promise.all(recipients.slice(start, start + 5).map(async contact => {
      const components = campaign.variables.length ? [{ type: 'body', parameters: campaign.variables.map(text => ({ type: 'text', text })) }] : undefined;
      const payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to: contact.phone.replace('+', ''), type: 'template', template: { name: campaign.templateName, language: { code: campaign.templateLanguage }, ...(components ? { components } : {}) } };
      try { const result = await whatsapp('{phoneId}/messages', 'POST', payload); return { contactId: contact.id, status: 'submitted', messageId: result.messages?.[0]?.id || null }; }
      catch (error) { return { contactId: contact.id, status: 'failed', error: error.message.slice(0, 250) }; }
    }));
    campaign.results.push(...batch); campaign.sentCount = campaign.results.filter(result => result.status === 'submitted').length; campaign.failedCount = campaign.results.length - campaign.sentCount; await persist();
  }
  campaign.status = campaign.sentCount ? 'Submitted' : 'Failed'; campaign.finishedAt = new Date().toISOString(); await persist();
}
async function whatsapp(pathname, method = 'GET', payload = undefined) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN; const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID; const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!token || !phoneId || !version) throw Object.assign(new Error('WhatsApp Business API is not configured.'), { status: 503 });
  const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(pathname.replace('{phoneId}', phoneId))}`;
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) }, body: payload ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(() => ({})); if (!response.ok) throw Object.assign(new Error(data?.error?.message || `WhatsApp API error (${response.status}).`), { status: 502 }); return data;
}
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost'); const route = url.pathname;
  if (!route.startsWith('/api/')) return serveStatic(req, res, route);
  if (req.method === 'GET' && route === '/api/status') return sendJson(res, 200, { whatsappConfigured: !!(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_GRAPH_API_VERSION) });
  if (req.method === 'GET' && route === '/api/public/services') return sendJson(res, 200, { services: db.services.filter(s => s.published).map(({ id, name, category, description }) => ({ id, name, category, description })) });
  if (req.method === 'POST' && route === '/api/public/requests') {
    const ip = req.socket.remoteAddress || 'unknown'; const attempt = loginAttempts.get(`request:${ip}`) || { count: 0, until: 0 }; if (attempt.until > Date.now() && attempt.count >= 5) return sendJson(res, 429, { error: 'We have received several requests from this connection. Please try again later.' });
    const body = await readBody(req); const name = String(body.name || '').trim(); const phone = normalizePhone(body.phone); const details = String(body.details || '').trim();
    if (!name || name.length > 100 || !validPhone(phone) || details.length < 8 || details.length > 1500) return sendJson(res, 400, { error: 'Add your name, WhatsApp number with country code, and a short description of what you need.' });
    const request = { id: id(), name, phone, details, status: 'New', createdAt: new Date().toISOString() }; db.requests.unshift(request); await persist(); loginAttempts.set(`request:${ip}`, { count: attempt.until > Date.now() ? attempt.count + 1 : 1, until: Date.now() + 60 * 60 * 1000 }); return sendJson(res, 201, { received: true });
  }
  if (req.method === 'GET' && route === '/api/session') { const session = sessionFor(req); return sendJson(res, 200, { authenticated: !!session, ...(session ? { email: session.email } : {}) }); }
  if (req.method === 'POST' && route === '/api/login') {
    const ip = req.socket.remoteAddress || 'unknown'; const attempts = loginAttempts.get(ip) || { count: 0, until: Date.now() }; if (attempts.until > Date.now() && attempts.count >= 8) return sendJson(res, 429, { error: 'Too many attempts. Wait 15 minutes and try again.' });
    const body = await readBody(req); const email = String(body.email || '').trim().toLowerCase(); const password = String(body.password || '');
    const emailMatch = Buffer.from(email); const expectedEmail = Buffer.from(ADMIN_EMAIL); const passwordMatch = await scrypt(password, process.env.AUTH_SALT || ADMIN_EMAIL, 32); const expectedPassword = await scrypt(ADMIN_PASSWORD, process.env.AUTH_SALT || ADMIN_EMAIL, 32);
    const valid = emailMatch.length === expectedEmail.length && timingSafeEqual(emailMatch, expectedEmail) && timingSafeEqual(passwordMatch, expectedPassword);
    if (!valid) { const count = attempts.until < Date.now() ? 1 : attempts.count + 1; loginAttempts.set(ip, { count, until: count >= 8 ? Date.now() + 15 * 60 * 1000 : Date.now() + 15 * 60 * 1000 }); return sendJson(res, 401, { error: 'Email or password is incorrect.' }); }
    loginAttempts.delete(ip); const token = randomBytes(32).toString('base64url'); sessions.set(token, { email: ADMIN_EMAIL, expiresAt: Date.now() + 8 * 60 * 60 * 1000 }); return sendJson(res, 200, { email: ADMIN_EMAIL }, { 'Set-Cookie': cookie(token, 8 * 60 * 60) });
  }
  if (req.method === 'POST' && route === '/api/logout') { const session = sessionFor(req); if (session) sessions.delete(session.token); return sendJson(res, 204, null, { 'Set-Cookie': cookie('', 0) }); }

  const session = requireSession(req, res); if (!session) return;
  if (req.method === 'GET' && route === '/api/workspace') return sendJson(res, 200, publicWorkspace());
  if (req.method === 'POST' && route === '/api/services') {
    const body = await readBody(req); const name = String(body.name || '').trim(); const category = String(body.category || '').trim(); const description = String(body.description || '').trim(); if (!name || name.length > 100 || !description || description.length > 500) return sendJson(res, 400, { error: 'Enter a service name and a description (up to 500 characters).' });
    const service = { id: id(), name, category: category.slice(0, 50) || 'Service', description, published: body.published !== false, createdAt: new Date().toISOString() }; db.services.unshift(service); await persist(); return sendJson(res, 201, service);
  }
  const serviceRoute = route.match(/^\/api\/services\/([^/]+)$/);
  if (req.method === 'PATCH' && serviceRoute) { const service = db.services.find(s => s.id === decodeURIComponent(serviceRoute[1])); if (!service) return sendJson(res, 404, { error: 'Service not found.' }); const body = await readBody(req); if (typeof body.published === 'boolean') service.published = body.published; await persist(); return sendJson(res, 200, service); }
  if (req.method === 'DELETE' && serviceRoute) { const sid = decodeURIComponent(serviceRoute[1]); db.services = db.services.filter(s => s.id !== sid); await persist(); return sendJson(res, 204, null); }
  const requestRoute = route.match(/^\/api\/requests\/([^/]+)$/);
  if (req.method === 'PATCH' && requestRoute) { const item = db.requests.find(r => r.id === decodeURIComponent(requestRoute[1])); if (!item) return sendJson(res, 404, { error: 'Request not found.' }); const body = await readBody(req); if (!['New', 'In progress', 'Resolved'].includes(body.status)) return sendJson(res, 400, { error: 'Choose a valid request status.' }); item.status = body.status; await persist(); return sendJson(res, 200, item); }
  if (req.method === 'GET' && route === '/api/whatsapp/templates') {
    const data = await whatsapp('{phoneId}/message_templates?fields=name,language,status,category,components&limit=100');
    const templates = (data.data || []).filter(t => t.status === 'APPROVED' && ['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(t.category)).map(t => ({ name: t.name, language: t.language, category: t.category, body: t.components?.find(c => c.type === 'BODY')?.text || '' }));
    return sendJson(res, 200, { templates });
  }
  if (req.method === 'POST' && route === '/api/audiences') {
    const body = await readBody(req); const name = String(body.name || '').trim(); if (!name || name.length > 60) return sendJson(res, 400, { error: 'Audience name is required (up to 60 characters).' }); if (db.audiences.some(a => a.name.toLowerCase() === name.toLowerCase())) return sendJson(res, 409, { error: 'An audience with this name already exists.' });
    const audience = { id: id(), name, description: String(body.description || '').trim().slice(0, 140), createdAt: new Date().toISOString() }; db.audiences.push(audience); await persist(); return sendJson(res, 201, audience);
  }
  const audienceDelete = route.match(/^\/api\/audiences\/([^/]+)$/);
  if (req.method === 'DELETE' && audienceDelete) { const aid = decodeURIComponent(audienceDelete[1]); db.audiences = db.audiences.filter(a => a.id !== aid); for (const c of db.contacts) c.audienceIds = (c.audienceIds || []).filter(x => x !== aid); await persist(); return sendJson(res, 204, null); }
  if (req.method === 'POST' && route === '/api/contacts') {
    const body = await readBody(req); const name = String(body.name || '').trim(); const phone = normalizePhone(body.phone); const optedIn = body.optedIn === true; const consentSource = String(body.consentSource || '').trim();
    if (!name || name.length > 100) return sendJson(res, 400, { error: 'Enter a contact name (up to 100 characters).' }); if (!validPhone(phone)) return sendJson(res, 400, { error: 'Use an international phone number, for example +919876543210.' }); if (db.contacts.some(c => c.phone === phone)) return sendJson(res, 409, { error: 'This phone number is already in your contacts.' }); if (optedIn && !consentSource) return sendJson(res, 400, { error: 'Add where or when this person agreed to receive WhatsApp updates.' });
    const allowed = new Set(db.audiences.map(a => a.id)); const contact = { id: id(), name, phone, audienceIds: [...new Set((body.audienceIds || []).filter(x => allowed.has(x)))], optedIn, consentSource: optedIn ? consentSource.slice(0, 100) : '', consentAt: optedIn ? new Date().toISOString() : null, createdAt: new Date().toISOString() }; db.contacts.push(contact); await persist(); return sendJson(res, 201, contact);
  }
  if (req.method === 'POST' && route === '/api/contacts/import') {
    const body = await readBody(req); if (typeof body.csv !== 'string' || body.csv.length > 5_000_000) return sendJson(res, 400, { error: 'Upload a CSV file smaller than 5 MB.' }); const rows = csvRows(body.csv); const audienceByName = new Map(db.audiences.map(a => [a.name.toLowerCase(), a.id])); const defaultId = body.defaultAudience ? audienceByName.get(String(body.defaultAudience).toLowerCase()) : null; let imported = 0, skipped = 0;
    for (const row of rows) { const name = String(row.name || '').trim(); const phone = normalizePhone(row.phone); const optedIn = ['true', 'yes', '1'].includes(String(row.opted_in || '').toLowerCase()); const consentSource = String(row.consent_source || '').trim(); if (!name || name.length > 100 || !validPhone(phone) || db.contacts.some(c => c.phone === phone) || (optedIn && !consentSource)) { skipped++; continue; } const names = String(row.audiences || '').split('|').map(x => x.trim().toLowerCase()).filter(Boolean); const audienceIds = [...new Set([...(defaultId ? [defaultId] : []), ...names.map(n => audienceByName.get(n)).filter(Boolean)])]; db.contacts.push({ id: id(), name, phone, audienceIds, optedIn, consentSource: optedIn ? consentSource.slice(0, 100) : '', consentAt: optedIn ? new Date().toISOString() : null, createdAt: new Date().toISOString() }); imported++; }
    await persist(); return sendJson(res, 200, { imported, skipped });
  }
  const contactDelete = route.match(/^\/api\/contacts\/([^/]+)$/);
  if (req.method === 'DELETE' && contactDelete) { const cid = decodeURIComponent(contactDelete[1]); db.contacts = db.contacts.filter(c => c.id !== cid); await persist(); return sendJson(res, 204, null); }
  if (req.method === 'POST' && route === '/api/campaigns') {
    const body = await readBody(req); const name = String(body.name || '').trim().slice(0, 100); const audienceIds = [...new Set((body.audienceIds || []).filter(aid => db.audiences.some(a => a.id === aid)))]; const send = body.send === true;
    if (!name || !audienceIds.length) return sendJson(res, 400, { error: 'Campaign name and at least one audience are required.' });
    const eligible = db.contacts.filter(c => c.optedIn && c.consentSource && c.audienceIds?.some(aid => audienceIds.includes(aid)));
    if (send && !eligible.length) return sendJson(res, 400, { error: 'The selected audiences have no contacts with recorded WhatsApp consent.' });
    const campaign = { id: id(), name, audienceIds, audienceNames: audienceName(audienceIds), templateName: String(body.templateName || '').slice(0, 100), templateLanguage: String(body.templateLanguage || '').slice(0, 20), variables: (body.variables || []).map(x => String(x).slice(0, 500)).slice(0, 10), internalNote: String(body.internalNote || '').slice(0, 500), status: 'Draft', recipientCount: eligible.length, sentCount: 0, results: [], createdAt: new Date().toISOString() };
    if (send) {
      if (!body.confirmedConsent || !campaign.templateName || !campaign.templateLanguage) return sendJson(res, 400, { error: 'Confirm consent and choose an approved template before sending.' });
      const templates = await whatsapp('{phoneId}/message_templates?fields=name,language,status&limit=100'); const approved = (templates.data || []).some(t => t.name === campaign.templateName && t.language === campaign.templateLanguage && t.status === 'APPROVED'); if (!approved) return sendJson(res, 400, { error: 'This WhatsApp template is not currently approved. Refresh the page and choose an approved template.' });
      campaign.status = 'Sending'; db.campaigns.unshift(campaign); await persist(); processCampaign(campaign.id).catch(error => console.error('Campaign processing failed:', error));
      return sendJson(res, 202, { campaign, sentCount: 0, message: `Campaign queued for ${eligible.length} opted-in contacts. Delivery status will update as WhatsApp responds.` });
    }
    db.campaigns.unshift(campaign); await persist(); return sendJson(res, 201, { campaign, message: 'Campaign draft saved.' });
  }
  const campaignResults = route.match(/^\/api\/campaigns\/([^/]+)$/);
  if (req.method === 'GET' && campaignResults) { const campaign = db.campaigns.find(c => c.id === decodeURIComponent(campaignResults[1])); return campaign ? sendJson(res, 200, campaign) : sendJson(res, 404, { error: 'Campaign not found.' }); }
  return sendJson(res, 404, { error: 'Not found.' });
}
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
async function serveStatic(req, res, route) {
  if (route === '/index.html') { res.writeHead(302, { Location: '/admin', 'Cache-Control': 'no-store' }); return res.end(); }
  const safeRoute = decodeURIComponent(route);
  if (safeRoute.split(/[\\/]/).includes('..')) return sendJson(res, 404, { error: 'Not found.' });
  const distRoot = path.join(root, 'dist');
  let file;
  if (['/admin', '/admin/'].includes(safeRoute)) file = path.join(root, 'admin.html');
  else if (safeRoute === '/' || ['/services', '/offers', '/request'].includes(safeRoute)) file = path.join(distRoot, 'index.html');
  else if (safeRoute.startsWith('/assets/')) file = path.resolve(distRoot, safeRoute.slice(1));
  else file = path.resolve(root, safeRoute.slice(1));
  if (safeRoute.startsWith('/assets/') && !file.startsWith(`${distRoot}${path.sep}`)) return sendJson(res, 404, { error: 'Not found.' });
  if (!file.startsWith(`${root}${path.sep}`) || ['.env', 'server.mjs', 'workspace.json'].includes(path.basename(file))) return sendJson(res, 404, { error: 'Not found.' });
  try {
    const content = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" });
    res.end(content);
  } catch { sendJson(res, 404, { error: 'Not found.' }); }
}
const server = http.createServer((req, res) => { handle(req, res).catch(error => { if (!res.headersSent) sendJson(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' }); else res.destroy(); if (!error.status) console.error(error); }); });
server.listen(PORT, '0.0.0.0', () => console.log(`Apromotion listening on port ${PORT}`));

