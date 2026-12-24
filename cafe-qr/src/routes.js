export function parseCafeRoute(pathname, search) {
  const match = /^\/menu\/([a-z0-9-]+)\/([1-9]\d{0,2})\/?$/.exec(pathname);
  if (match && Number(match[2]) <= 300) return { role: 'customer', cafe: match[1], table: Number(match[2]), valid: true };
  if (pathname === '/owner' || pathname === '/owner/') return { role: 'owner', valid: true };
  if (pathname === '/') return { role: 'landing', valid: true };
  return { role: 'unknown', valid: false };
}
export function customerMenuUrl(origin, cafe, table) {
  return `${origin}/menu/${cafe}/${table}`;
}
