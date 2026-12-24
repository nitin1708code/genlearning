export const categories = ['All favourites', 'Coffee', 'Cold drinks', 'All-day bites', 'Something sweet'];
const image = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=85`;
export const initialMenu = [
  { id: 'latte', name: 'Signature iced latte', category: 'Coffee', price: 220, description: 'Slow mornings, double espresso & creamy milk.', image: image('photo-1461023058943-07fcbe16d735'), tag: 'HOUSE FAVOURITE', veg: true, available: true },
  { id: 'toast', name: 'Avocado sourdough', category: 'All-day bites', price: 320, description: 'Smashed avocado, cherry tomatoes & a little crunch.', image: image('photo-1525351484163-7529414344d8'), tag: 'FRESHLY MADE', veg: true, available: true },
  { id: 'cappuccino', name: 'Classic cappuccino', category: 'Coffee', price: 180, description: 'A rich espresso hug under a cloud of microfoam.', image: image('photo-1572442388796-11668a67e53d'), tag: '', veg: true, available: true },
  { id: 'croissant', name: 'Butter croissant', category: 'Something sweet', price: 160, description: 'Golden, flaky layers. Baked for your coffee break.', image: image('photo-1555507036-ab1f4038808a'), tag: 'BAKED DAILY', veg: true, available: true },
  { id: 'matcha', name: 'Iced matcha latte', category: 'Cold drinks', price: 260, description: 'Earthy matcha, chilled milk & a moment of calm.', image: image('photo-1515823064-d6e0c04616a7'), tag: '', veg: true, available: true },
  { id: 'pancakes', name: 'Berry pancakes', category: 'All-day bites', price: 290, description: 'Fluffy stacks, seasonal berries & maple drizzle.', image: image('photo-1528207776546-365bb710ee93'), tag: 'WEEKEND ENERGY', veg: false, available: true },
  { id: 'brownie', name: 'Chocolate brownie', category: 'Something sweet', price: 190, description: 'Fudgy chocolate, crisp edges, happy endings.', image: image('photo-1606313564200-e75d5e30476c'), tag: '', veg: true, available: false },
  { id: 'orange', name: 'Fresh orange juice', category: 'Cold drinks', price: 170, description: 'Just oranges. Freshly squeezed sunshine in a glass.', image: image('photo-1613478223719-2ab802602423'), tag: '', veg: true, available: true },
];
export const defaults = { name: 'Sable Café', radius: 100, locationEnabled: false, lat: '', lng: '', phoneRequired: false, trialEnds: null };
export const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
export const cafePageTitle = (name, table) => `${String(name || 'Café').trim()} | Table ${table} Menu`;
export function distanceMeters(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2-lat1)*r/2)**2 + Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin((lon2-lon1)*r/2)**2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
export function orderItems(cart, menu) {
  return Object.entries(cart).map(([id, quantity]) => {
    const item = menu.find(item => item.id === id);
    if (!item?.available) throw new Error('An item is no longer available. Please update your bag.');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new Error('Choose between 1 and 20 of each item.');
    return { id, name: item.name, price: item.price, quantity };
  });
}
export function validateCheckout({ phone, phoneRequired, items, online, trialEnds }) {
  if (!online) throw new Error('You’re offline. Reconnect and try again. Your bag is saved.');
  if (trialEnds && Date.now() > trialEnds) throw new Error('Ordering is paused. Please speak to the café staff.');
  if (!items.length) throw new Error('Add something delicious to your bag first.');
  if ((phoneRequired || phone) && !/^\d{10}$/.test(phone)) throw new Error('Please enter a 10-digit mobile number.');
}
