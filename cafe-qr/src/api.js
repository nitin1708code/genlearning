export const supabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
const base = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
let refreshPromise;

function refreshOwnerSession() {
  if (!refreshPromise) refreshPromise = (async () => {
    const session = ownerSession();
    if (!session?.refresh_token) return null;
    const refresh = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (!refresh.ok) return null;
    const renewed = await refresh.json();
    const next = { ...session, access_token: renewed.access_token, refresh_token: renewed.refresh_token };
    sessionStorage.setItem('cafe-owner-session', JSON.stringify(next));
    return next.access_token;
  })().finally(() => { refreshPromise = undefined; });
  return refreshPromise;
}

async function request(path, options = {}, token) {
  const send = access => fetch(base + path, { ...options,
    headers: { apikey: key, Authorization: `Bearer ${access || key}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let response = await send(token);
  if (response.status === 401 && token) {
    const renewedAccess = await refreshOwnerSession();
    if (renewedAccess) response = await send(renewedAccess);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Could not connect. Please try again.');
  return data;
}
export function getPublicMenu(slug, table) {
  return request('/rest/v1/rpc/customer_menu', { method: 'POST', body: JSON.stringify({ p_slug: slug, p_table: table }) });
}
export function placeOrder(slug, table, items, note, phone, consent, coords) {
  return request('/rest/v1/rpc/place_cafe_order', { method: 'POST', body: JSON.stringify({
    p_slug: slug, p_table: table, p_items: items.map(item => ({ id: item.id, quantity: item.quantity })),
    p_note: note || null, p_phone: phone || null, p_consent: consent, p_lat: coords?.latitude ?? null, p_lng: coords?.longitude ?? null,
  }) });
}
export function ownerSession() { try { return JSON.parse(sessionStorage.getItem('cafe-owner-session')); } catch { return null; } }
export async function ownerOrders() {
  const session = ownerSession();
  if (!session?.access_token) throw new Error('Sign in first.');
  return request(`/rest/v1/orders?select=id,status,total_paise,note,phone,offers_consent,location_verification,created_at,cafe_tables(number),order_items(name,unit_paise,quantity)&cafe_id=eq.${session.cafe.id}&order=created_at.desc&limit=100`, {}, session.access_token);
}
export async function ownerMenu() {
  const session = ownerSession();
  return request(`/rest/v1/menu_items?select=*&cafe_id=eq.${session.cafe.id}&order=created_at.asc`, {}, session.access_token);
}
export async function ownerTables() {
  const session = ownerSession();
  return request(`/rest/v1/cafe_tables?select=id,number&cafe_id=eq.${session.cafe.id}&order=number.asc`, {}, session.access_token);
}
export async function addOwnerTables(numbers) {
  const session = ownerSession();
  return request('/rest/v1/cafe_tables', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify(numbers.map(number => ({ cafe_id: session.cafe.id, number }))),
  }, session.access_token);
}
export async function updateOrder(id, status) {
  const session = ownerSession();
  await request(`/rest/v1/orders?id=eq.${id}&cafe_id=eq.${session.cafe.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status }) }, session.access_token);
}
export async function saveMenuItem(item) {
  const session = ownerSession();
  const data = { cafe_id: session.cafe.id, name: item.name, description: item.description || '', category: item.category, price_paise: Math.round(Number(item.price) * 100), image_url: item.image || null, available: item.available, vegetarian: item.veg };
  return request(`/rest/v1/menu_items${item.id ? `?id=eq.${item.id}&cafe_id=eq.${session.cafe.id}` : ''}`, { method: item.id ? 'PATCH' : 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(data) }, session.access_token);
}
export async function ownerSettings() {
  const session = ownerSession();
  return request(`/rest/v1/cafes?select=*&id=eq.${session.cafe.id}&limit=1`, {}, session.access_token);
}
export async function saveOwnerSettings(config) {
  const session = ownerSession();
  return request(`/rest/v1/cafes?id=eq.${session.cafe.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: config.name, radius_m: Number(config.radius), latitude: config.lat === '' ? null : Number(config.lat), longitude: config.lng === '' ? null : Number(config.lng), location_enabled: config.locationEnabled, phone_required: config.phoneRequired }) }, session.access_token);
}

export async function uploadMenuPhoto(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP photo.');
  if (file.size > 5*1024*1024) throw new Error('Choose a photo smaller than 5 MB.');
  const session=ownerSession();
  if(!session?.access_token) throw new Error('Please sign in again.');
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  const path=session.cafe.id+'/'+crypto.randomUUID()+'.'+ext;
  await request('/storage/v1/object/cafe-menu/'+path,{method:'POST',headers:{'Content-Type':file.type,'Cache-Control':'max-age=31536000'},body:file},session.access_token);
  return base+'/storage/v1/object/public/cafe-menu/'+path;
}
