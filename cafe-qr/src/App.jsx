import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ArrowRight, Coffee, Search, ShoppingBag, Plus, Minus, X, Leaf, Clock3, MapPin, SlidersHorizontal, Check, ChevronDown, Sparkles, LayoutDashboard, QrCode, Utensils, Settings, Bell, Download, Volume2, WifiOff, Heart, Camera, Mail, ArrowLeft, CircleCheck, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { parseCafeRoute, customerMenuUrl } from './routes';
import OwnerGate from './OwnerGate';
import { uploadMenuPhoto, supabaseConfigured, getPublicMenu, placeOrder, ownerOrders, ownerMenu, updateOrder, saveMenuItem, ownerSettings, saveOwnerSettings, ownerSession, ownerTables, addOwnerTables } from './api';
import { initialMenu, defaults, categories, money, orderItems, validateCheckout, distanceMeters, cafePageTitle } from './model';

function read(key, fallback) { try { return JSON.parse(localStorage.getItem('sable-' + key)) ?? fallback; } catch { return fallback; } }
function useStore(key, fallback) {
  const [value, set] = useState(() => read(key, fallback));
  useEffect(() => { const update = e => { if (e.key === 'sable-' + key) set(read(key, fallback)); }; window.addEventListener('storage', update); return () => window.removeEventListener('storage', update); }, [key]);
  const save = next => set(previous => { const result = typeof next === 'function' ? next(previous) : next; localStorage.setItem('sable-' + key, JSON.stringify(result)); return result; });
  return [value, save];
}
const route = parseCafeRoute(location.pathname, location.search);
const initialTable = route.table || 3;

export default function App() {
  const [previewMenu, setPreviewMenu] = useStore('menu', initialMenu);
  const [previewOrders, setPreviewOrders] = useStore('orders', []);
  const [previewSettings, setPreviewSettings] = useStore('settings', defaults);
  const [remoteMenu, setRemoteMenu] = useState([]);
  const [remoteOrders, setRemoteOrders] = useState([]);
  const [remoteSettings, setRemoteSettings] = useState(defaults);
  const [menu, setMenu] = supabaseConfigured ? [remoteMenu, setRemoteMenu] : [previewMenu, setPreviewMenu];
  const [orders, setOrders] = supabaseConfigured ? [remoteOrders, setRemoteOrders] : [previewOrders, setPreviewOrders];
  const [settings, setSettings] = supabaseConfigured ? [remoteSettings, setRemoteSettings] : [previewSettings, setPreviewSettings];
  const [cart, setCart] = useStore('cart-' + (route.cafe || 'sable-cafe') + '-' + initialTable, {});
  const [view, setView] = useState(route.role === 'owner' ? 'studio' : 'menu');
  const [category, setCategory] = useState(categories[0]);
  const [search, setSearch] = useState('');
  const [veg, setVeg] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [placed, setPlaced] = useState(null);
  const [dimmed, setDimmed] = useState(false);
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuLoading, setMenuLoading] = useState(supabaseConfigured && route.role === 'customer');
  const [menuError, setMenuError] = useState('');
  const [menuRetry, setMenuRetry] = useState(0);
  const [install, setInstall] = useState(null);
  const [installHelp, setInstallHelp] = useState(false);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = Object.entries(cart).reduce((sum, [id, quantity]) => sum + (menu.find(item => item.id === id)?.price || 0) * quantity, 0);
  useEffect(() => {
    const net = () => setOnline(navigator.onLine);
    const hash = () => setView(route.role === 'owner' ? 'studio' : 'menu');
    const prompt = e => { e.preventDefault(); setInstall(e); };
    window.addEventListener('online', net); window.addEventListener('offline', net); window.addEventListener('hashchange', hash); window.addEventListener('beforeinstallprompt', prompt);
    return () => { window.removeEventListener('online', net); window.removeEventListener('offline', net); window.removeEventListener('hashchange', hash); window.removeEventListener('beforeinstallprompt', prompt); };
  }, []);
  useEffect(() => {
    if (!supabaseConfigured || route.role !== 'customer') return;
    let active = true;
    setMenuLoading(true); setMenuError('');
    getPublicMenu(route.cafe, initialTable).then(data => {
      if (!active) return;
      setMenu(data.items.map(item => ({ ...item, tag: '' })));
      setSettings({ ...defaults, ...data.cafe }); setMenuLoading(false);
    }).catch(error => { if (active) { setMenuError(error.message); setMenuLoading(false); } });
    return () => { active = false; };
  }, [menuRetry]);
  useEffect(() => {
    document.title = route.role === 'customer' ? (menuLoading ? 'Loading café menu' : menuError ? 'Menu unavailable' : cafePageTitle(settings.name, initialTable)) : route.role === 'owner' ? 'Café studio' : 'Café menu';
  }, [settings.name, menuLoading, menuError]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => { if (!placed) return; const timer = setTimeout(() => setDimmed(true), 10000); return () => clearTimeout(timer); }, [placed]);
  useEffect(() => { document.body.style.overflow = cartOpen || placed ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [cartOpen, placed]);
  const changeQuantity = (id, amount) => setCart(current => { const next = { ...current }; next[id] = Math.min(20, (next[id] || 0) + amount); if (next[id] <= 0) delete next[id]; return next; });
  const navigate = target => { location.href = target === 'studio' ? '/owner' : customerMenuUrl(location.origin, route.cafe || 'sable-cafe', initialTable); };
  const installApp = async () => { if (install) { await install.prompt(); setInstall(null); } else setInstallHelp(true); };
  const checkout = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const currentMenu = supabaseConfigured ? menu : read('menu', initialMenu), config = supabaseConfigured ? settings : read('settings', defaults);
      const items = orderItems(cart, currentMenu);
      validateCheckout({ phone, phoneRequired: config.phoneRequired, items, online: navigator.onLine, trialEnds: config.trialEnds });
      const latest = supabaseConfigured ? [] : read('orders', []);
      if (latest.some(order => order.table === initialTable && Date.now() - order.createdAt < 30000)) throw new Error('Your last order just arrived. Please wait 30 seconds before ordering again.');
      let verification = 'unverified';
      let coords = null;
      if (config.locationEnabled) {
        coords = await new Promise(resolve => navigator.geolocation ? navigator.geolocation.getCurrentPosition(position => resolve(position.coords), () => resolve(null), { timeout: 8000, maximumAge: 0, enableHighAccuracy: true }) : resolve(null));
        if (coords) {
          // Production coordinates are checked by Supabase, never against client defaults.
          if (!supabaseConfigured && distanceMeters(coords.latitude, coords.longitude, Number(config.lat), Number(config.lng)) > config.radius) throw new Error('Order sirf cafe ke andar se ho sakta hai. Please ask the staff if your location looks incorrect.');
          verification = 'verified';
        }
      }
      if (!navigator.onLine) throw new Error('Connection lost. Your bag is saved. Please reconnect and retry.');
      const saved = supabaseConfigured ? await placeOrder(route.cafe, initialTable, items, note, phone, consent, coords) : null;
      const order = { id: saved?.id || crypto.randomUUID(), table: initialTable, items, total: saved?.total ?? items.reduce((sum, item) => sum + item.price * item.quantity, 0), note, phone, consent, verification: saved?.verification || verification, status: 'received', createdAt: Date.now() };
      if (!supabaseConfigured) setOrders(current => [order, ...current]); setCart({}); setPlaced(order); setDimmed(false); setCartOpen(false); setPhone(''); setNote(''); setConsent(false);
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  };
  const filtered = menu.filter(item => (category === categories[0] || item.category === category) && (!veg || item.veg) && (item.name + item.description).toLowerCase().includes(search.toLowerCase()));
  if (menuLoading) return <main className="owner-gate"><p>Loading your café menu…</p></main>;
  if (menuError) return <main className="owner-gate"><div role="alert"><h1>Menu unavailable</h1><p>{menuError}</p><p>Check your connection and scan the QR on your table.</p><button className="primary" onClick={() => setMenuRetry(value => value + 1)}>Try again</button></div></main>;
  if (route.role === 'landing') return <main className="owner-gate"><div><h1>Welcome to the café</h1><p>Please scan the QR code at your table to open the right menu.</p></div></main>;
  if (!route.valid) return <main className="owner-gate"><h1>Table not found</h1><p>Please scan the QR code on your table again.</p></main>;
  if (route.role === 'owner') return <><OwnerGate><Studio {...{menu,setMenu,orders,setOrders,settings,setSettings,installApp,setNotice}} /></OwnerGate>{!online && <div className="offline" role="alert">You’re offline. New orders will appear when the connection returns.</div>}{notice && <div className="toast" role="alert"><span>{notice}</span><button aria-label="Dismiss message" onClick={()=>setNotice('')}><X size={17}/></button></div>}{installHelp && <div className="overlay" onClick={()=>setInstallHelp(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close icon-button" aria-label="Close install instructions" onClick={()=>setInstallHelp(false)}><X/></button><h2>Install your café app</h2><p>iPhone: Open in Safari, tap Share, then Add to Home Screen.</p><p>Android: Open in Chrome and choose Install app or Add to Home screen.</p><p>Keep the owner dashboard open to receive new orders.</p></div></div>}</>;
  return <>
    {route.role === 'owner' && <div className="demo-strip"><span><span className="live-dot" /> A little café, thoughtfully connected.</span><span>Interactive demo <i /> Stored on this device</span></div>}
    {!online && <div className="offline"><WifiOff size={16} /> You’re offline. Browse the saved menu. Reconnect to place an order.</div>}
    <header className="header"><button className="brand" onClick={() => navigate('menu')} aria-label={`${settings.name} menu`}><span className="brand-icon"><Coffee size={27} strokeWidth={1.5} /></span><span>{settings.name}<small>TABLE {String(initialTable).padStart(2, '0')} · OFFICIAL MENU</small></span></button>{route.role === 'owner' && <nav><button onClick={() => navigate('menu')}>Customer menu <ArrowUpRight size={14}/></button><span>Café studio</span></nav>}<div className="header-actions"><span className="table-pill"><MapPin size={15} /> Table {String(initialTable).padStart(2, '0')}</span><button className="bag-button" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${cartCount} items`}><ShoppingBag size={20} /><span>{cartCount}</span></button></div></header>
    {view === 'menu' ? <main className="page customer-only">
      
      <div className="welcome-bar"><div><span className="welcome-icon"><Utensils size={20}/></span><p>You’ve got the best seat.<small>Order here. We’ll bring the good stuff to Table {initialTable}.</small></p></div><span><span className="live-dot"/> Fresh from our kitchen <span className="divider">|</span><Clock3 size={15} /> 10–15 min <small>estimated</small></span></div>
      <section id="menu" className="menu-section"><div className="section-heading"><div className="heading-title"><span className="eyebrow">{settings.name.toUpperCase()} · TABLE {initialTable}</span><h2>The good stuff<span>.</span></h2></div><label className="search"><Search size={18}/><input aria-label="Search menu" placeholder="Find your craving…" value={search} onChange={e => setSearch(e.target.value)} />{search && <button onClick={() => setSearch('')} aria-label="Clear search"><X size={15}/></button>}</label></div>
      <div className="filters"><div className="categories">{categories.map((name, index) => <button key={name} className={category === name ? 'selected' : ''} onClick={() => setCategory(name)}>{index === 0 ? <Sparkles size={15}/> : index === 1 ? <Coffee size={15}/> : index === 2 ? '◒' : index === 3 ? <Utensils size={15}/> : '♡'}{name}</button>)}</div><button className={'veg-filter ' + (veg ? 'on' : '')} aria-pressed={veg} onClick={() => setVeg(!veg)}><span className="veg-mark"/> Veg only <span className="switch"><i/></span></button></div>
      <div className="menu-label"><span>{category === categories[0] ? 'Your new favourites are waiting' : category}<span className="count">{filtered.length} items</span></span><span>Thoughtfully made. Happily served.</span></div>
      <div className="food-grid">{filtered.map(item => <article className={'food-card ' + (!item.available ? 'unavailable' : '')} key={item.id}><div className="food-image"><img src={item.image || '/icon.svg'} alt={item.name} loading="lazy" onError={e => { e.currentTarget.src = '/icon.svg'; }} />{item.tag && <span className="food-tag">{item.id === 'latte' && <Sparkles size={11}/>} {item.tag}</span>}<span title={item.veg ? 'Vegetarian' : 'Contains egg'} className={'diet-mark ' + (!item.veg ? 'egg' : '')}><i /></span>{!item.available && <span className="sold-out">Back soon</span>}</div><div className="food-info"><h3>{item.name}</h3><p>{item.description}</p><div className="food-bottom"><strong>{money(item.price)}</strong>{!item.available ? <span className="muted">Sold out today</span> : cart[item.id] ? <div className="quantity"><button aria-label={`Remove one ${item.name}`} onClick={() => changeQuantity(item.id, -1)}><Minus size={14}/></button><span>{cart[item.id]}</span><button aria-label={`Add one ${item.name}`} onClick={() => changeQuantity(item.id, 1)} disabled={cart[item.id] >= 20}><Plus size={14}/></button></div> : <button className="add-button" onClick={() => changeQuantity(item.id, 1)}>Add <Plus size={15}/></button>}</div></div></article>)}</div>
      {!filtered.length && <div className="empty"><Search size={32}/><h3>No bites found</h3><p>Try another craving or explore all favourites.</p><button className="secondary" onClick={() => { setSearch(''); setCategory(categories[0]); setVeg(false); }}>Show everything</button></div>}</section>
      
      
    </main> : <Studio {...{menu,setMenu,orders,setOrders,settings,setSettings,installApp,setNotice}} />}
    {cartCount > 0 && !cartOpen && !placed && view === 'menu' && <button className="floating-bag" onClick={() => setCartOpen(true)}><span className="bag-count">{cartCount}</span><span>A little happiness in your bag<small>View your order</small></span><strong>{money(total)}</strong><ArrowRight size={18}/></button>}
    {cartOpen && <div className="overlay" onClick={() => setCartOpen(false)}><aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Your order" onClick={e => e.stopPropagation()}><div className="drawer-header"><div><span className="eyebrow">MADE FOR TABLE {initialTable}</span><h2>Your little bag<span>.</span></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close bag"><X/></button></div>{!cartCount ? <div className="empty"><ShoppingBag size={42}/><h3>A good thing starts here.</h3><p>Add a coffee, a bite, or a little of both.</p><button className="primary" onClick={() => setCartOpen(false)}>Explore the menu <ArrowRight size={16}/></button></div> : <><div className="cart-scroll">{Object.entries(cart).map(([id,quantity]) => {const item=menu.find(item=>item.id===id);return <div className="cart-item" key={id}><img src={item?.image || '/icon.svg'} alt=""/><div><strong>{item?.name || 'Unavailable item'}</strong><small>{money(item?.price || 0)}</small><div className="quantity"><button aria-label={`Remove one ${item?.name}`} onClick={()=>changeQuantity(id,-1)}><Minus size={13}/></button><span>{quantity}</span><button aria-label={`Add one ${item?.name}`} onClick={()=>changeQuantity(id,1)}><Plus size={13}/></button></div></div><strong>{money((item?.price || 0)*quantity)}</strong><button className="icon-button" aria-label={`Remove ${item?.name}`} onClick={()=>setCart(current=>{const next={...current};delete next[id];return next;})}><Trash2 size={15}/></button></div>})}<label className="field">A little note for our kitchen <span>optional</span><textarea maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="Less sugar? No onions? We’re listening."/></label><label className="field">Mobile number <span>{settings.phoneRequired?'required':'optional'}</span><input type="tel" inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" value={phone} onChange={e=>setPhone(e.target.value.replace(/\D/g,''))}/><small>Only to help us with your order.</small></label><label className="check-field"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I’d also like café offers on this number.</label><div className="cart-note"><MapPin size={17}/><span>{settings.locationEnabled?'We’ll check your location when you order. If unavailable, staff will verify your table.':'Our staff will confirm your table before preparing your order.'}</span></div></div><div className="cart-checkout"><div><span>Total</span><strong>{money(total)}</strong></div><small>Menu prices are final · Pay at the café</small><button className="primary" disabled={busy || !online} onClick={checkout}>{busy?'Checking your order…':'Place my order'}<ArrowRight size={18}/></button><p>{online?'Sit back. We’ll take it from here.':'Reconnect to send your order. Your bag is saved.'}</p></div></>}</aside></div>}
    {placed && <div className={'thankyou '+(dimmed?'dimmed':'')} role="dialog" aria-modal="true" aria-label="Order placed"><span className="eyebrow">{settings.name.toUpperCase()}</span><div className="success-icon"><Check size={42}/></div><h1>Good things<br/>are on their <em>way.</em></h1><p>Order placed. Thank you!</p><span>Table {placed.table} · {money(placed.total)} · #{placed.id.slice(0,6).toUpperCase()}</span><div className="status-line"><span className="live-dot"/>{orders.find(o=>o.id===placed.id)?.status || 'received'}{placed.verification==='unverified'?' · Staff will confirm your table':''}</div><button className="primary" onClick={()=>{setPlaced(null);setDimmed(false);}}>Back to our menu <ArrowRight size={16}/></button><small>{dimmed?'Tap anywhere to brighten the screen.':'We’ll dim this screen in 10 seconds. Take a little pause.'}</small>{dimmed&&<button className="wake-screen" aria-label="Brighten screen" onClick={()=>setDimmed(false)}/>}</div>}
    {installHelp && <div className="overlay" onClick={()=>setInstallHelp(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close icon-button" onClick={()=>setInstallHelp(false)} aria-label="Close install instructions"><X/></button><Download size={30}/><h2>Your café, one tap away.</h2><p><strong>iPhone</strong><br/>Open this page in Safari. Tap Share, then Add to Home Screen.</p><p><strong>Android / desktop</strong><br/>In Chrome’s menu, choose Install app or Add to Home screen when available. Installation needs HTTPS or localhost.</p></div></div>}
    {notice && <div className="toast" role="alert"><span>{notice}</span><button aria-label="Dismiss message" onClick={()=>setNotice('')}><X size={17}/></button></div>}
  </>;
}

function Studio({menu,setMenu,orders,setOrders,settings,setSettings,installApp,setNotice}) {
  const [tab,setTab]=useState('Orders');
  const [remoteError,setRemoteError]=useState('');
  const [tables,setTables]=useState(supabaseConfigured?[]:Array.from({length:30},(_,i)=>i+1));
  const [tableCount,setTableCount]=useState(1);
  const [tableBusy,setTableBusy]=useState(false);
  const loadOwner = async () => {
    if (!supabaseConfigured || loading.current) return;
    loading.current = true;
    try {
      const [rawOrders,rawMenu,rawSettings,rawTables]=await Promise.all([ownerOrders(),ownerMenu(),ownerSettings(),ownerTables()]);
      setTables(current => { const next = rawTables.map(t=>t.number); return JSON.stringify(current) === JSON.stringify(next) ? current : next; });
      setOrders(rawOrders.map(o=>({id:o.id,table:o.cafe_tables?.number,items:o.order_items?.map(i=>({id:i.name,name:i.name,price:i.unit_paise/100,quantity:i.quantity}))||[],total:o.total_paise/100,note:o.note,phone:o.phone,consent:o.offers_consent,verification:o.location_verification,status:o.status,createdAt:Date.parse(o.created_at)})));
      setMenu(rawMenu.map(i=>({id:i.id,name:i.name,description:i.description,category:i.category,price:i.price_paise/100,image:i.image_url,available:i.available,veg:i.vegetarian,tag:''})));
      if(rawSettings[0]) setSettings({name:rawSettings[0].name,radius:rawSettings[0].radius_m,lat:rawSettings[0].latitude??'',lng:rawSettings[0].longitude??'',locationEnabled:rawSettings[0].location_enabled,phoneRequired:rawSettings[0].phone_required,trialEnds:rawSettings[0].trial_ends_at?Date.parse(rawSettings[0].trial_ends_at):null});
      setRemoteError('');
    } catch(error) { setRemoteError(error.message); }
    finally { loading.current = false; }
  };
  useEffect(()=>{loadOwner();const timer=setInterval(loadOwner,3000);return()=>clearInterval(timer);},[]);
  const [statusFilter,setStatusFilter]=useState('Active');
  const [editor,setEditor]=useState(null);
  const [photoBusy,setPhotoBusy]=useState(false);
  const photoTask=useRef(0);
  const uploadPhoto=async event=>{
    const file=event.target.files?.[0]; event.target.value=''; if(!file)return;
    const task=++photoTask.current; setPhotoBusy(true);
    try { const image=await uploadMenuPhoto(file); if(photoTask.current===task)setEditor(current=>current?{...current,image}:current); }
    catch(error){setNotice(error.message);}
    finally{if(photoTask.current===task)setPhotoBusy(false);}
  };

  const [config,setConfig]=useState(settings);
  useEffect(()=>setConfig(settings),[JSON.stringify(settings)]);
  const loading = useRef(false);
  const seenOrders = useRef(null);
  const [newOrders, setNewOrders] = useState([]);
  const [detailId, setDetailId] = useState(null);
  const detail = orders.find(order => order.id === detailId);
  useEffect(() => {
    if (seenOrders.current === null) {
      if (!orders.length) return;
      seenOrders.current = new Set(orders.map(order => order.id));
      setNewOrders(orders.filter(order => order.status === 'received').map(order => order.id));
      return;
    }
    const arrivals = orders.filter(order => !seenOrders.current.has(order.id) && order.status === 'received');
    orders.forEach(order => seenOrders.current.add(order.id));
    if (arrivals.length) setNewOrders(current => [...new Set([...current, ...arrivals.map(order => order.id)])]);
  }, [orders]);
  const notification = orders.find(order => newOrders.includes(order.id) && order.status === 'received');
  const openDetails = id => { setDetailId(id); setNewOrders(current => current.filter(value => value !== id)); };

  const [qr,setQr]=useState('');const [table,setTable]=useState(3);
  useEffect(()=>{if(tables.length && !tables.includes(table))setTable(tables[0]);},[tables,table]);
  const addTables=async()=>{
    const count=Number(tableCount);
    if(!Number.isInteger(count)||count<1||count>300){setNotice('Choose 1 to 300 tables.');return;}
    const missing=Array.from({length:count},(_,i)=>i+1).filter(number=>!tables.includes(number));
    if(!missing.length){setNotice('Those tables already exist.');return;}
    setTableBusy(true);
    try{await addOwnerTables(missing);setTables(current=>[...current,...missing].sort((a,b)=>a-b));setNotice(missing.length+' tables added.');}
    catch(error){setNotice(error.message);}
    finally{setTableBusy(false);}
  };
  useEffect(()=>{if(supabaseConfigured&&!tables.includes(table)){setQr('');return;}let active=true;QRCode.toDataURL(customerMenuUrl(location.origin, ownerSession()?.cafe?.slug || 'sable-cafe', table),{width:700,margin:3,color:{dark:'#423a2b',light:'#ffffff'}}).then(url=>{if(active)setQr(url)});return()=>{active=false;};},[table,tables]);
  const today=orders.filter(o=>new Date(o.createdAt).toDateString()===new Date().toDateString());
  const served=today.filter(o=>o.status==='served');
  const active=orders.filter(o=>!['served','rejected'].includes(o.status));
  const changeStatus=async(id,status)=>{try{if(supabaseConfigured) await updateOrder(id,status);setOrders(current=>current.map(o=>o.id===id?{...o,status}:o));}catch(error){setNotice(error.message);}};
  const saveSettings=async e=>{e.preventDefault();if(config.locationEnabled && (config.lat===''||config.lng===''||!Number.isFinite(Number(config.lat))||!Number.isFinite(Number(config.lng))||Math.abs(Number(config.lat))>90||Math.abs(Number(config.lng))>180)){setNotice('Enter valid café coordinates before enabling location checks.');return;}try { if(supabaseConfigured) await saveOwnerSettings(config); setSettings({...config,radius:Number(config.radius)});setNotice('Café preferences saved.'); } catch(error) { setNotice(error.message); }};
  const saveItem=async e=>{e.preventDefault();if(photoBusy)return;if(!editor.name.trim()||Number(editor.price)<=0){setNotice('Add a name and a price above zero.');return;}try { if(supabaseConfigured) { await saveMenuItem(editor); await loadOwner(); } else setMenu(current=>editor.id?current.map(i=>i.id===editor.id?{...editor,price:Number(editor.price)}:i):[...current,{...editor,id:crypto.randomUUID(),price:Number(editor.price)}]); setEditor(null);setNotice('Your menu is updated.'); } catch(error) { setNotice(error.message); }};
  const topItems=Object.values(served.reduce((acc,o)=>{o.items.forEach(i=>{acc[i.id]??={name:i.name,quantity:0};acc[i.id].quantity+=i.quantity;});return acc;},{})).sort((a,b)=>b.quantity-a.quantity).slice(0,3);
  return <main className="studio page">
    {notification && !detail && <section className="new-order-popup" role="status" aria-live="polite"><Bell size={24}/><div><strong>New order · Table {notification.table}</strong><p>{money(notification.total)} · {notification.items.reduce((sum,item)=>sum+item.quantity,0)} items</p><button className="primary" onClick={()=>openDetails(notification.id)}>View order</button><button className="secondary" onClick={()=>setNewOrders(current=>current.filter(id=>id!==notification.id))}>Dismiss</button></div></section>}
    {detail && <div className="overlay" onClick={()=>setDetailId(null)}><section className="modal order-detail" role="dialog" aria-modal="true" aria-label="Order details" onClick={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==='Escape')setDetailId(null);}}><button autoFocus className="modal-close icon-button" aria-label="Close order details" onClick={()=>setDetailId(null)}><X/></button><h2>Table {detail.table}</h2><p>#{detail.id.slice(0,6).toUpperCase()} · {detail.status}</p><p>{new Date(detail.createdAt).toLocaleString()}</p>{detail.verification==='unverified'&&<p className="unverified">Confirm the customer's table before accepting.</p>}<ul>{detail.items.map((item,index)=><li key={index}>{item.quantity} × {item.name} — {money(item.price*item.quantity)}</li>)}</ul><h3>Total: {money(detail.total)}</h3>{detail.note&&<p>Kitchen note: {detail.note}</p>}{detail.phone&&<p>Phone: {detail.phone}</p>}<div className="order-buttons">{detail.status==='received'&&<><button className="secondary" onClick={()=>changeStatus(detail.id,'rejected')}>Reject</button><button className="primary" onClick={()=>changeStatus(detail.id,'preparing')}>Accept order</button></>}{detail.status==='preparing'&&<button className="primary" onClick={()=>changeStatus(detail.id,'served')}>Mark as served</button>}</div></section></div>}
<div className="studio-title"><div><span className="eyebrow">A CALMER WAY TO RUN YOUR CAFÉ</span><h1>Café studio<span>.</span></h1><p>A little overview of everything brewing.</p></div><button className="secondary" onClick={installApp}><Download size={16}/> Install app</button></div>{!supabaseConfigured && <div className="demo-warning"><Sparkles size={18}/><span>Local preview. Connect Supabase to receive real orders across devices.</span></div>}{remoteError && <div className="demo-warning" role="alert">{remoteError}</div>}<div className="stats"><div><span>Today’s sales <ArrowUpRight size={17}/></span><strong>{money(served.reduce((s,o)=>s+o.total,0))}</strong><small>From served orders</small></div><div><span>Orders today <ShoppingBag size={17}/></span><strong>{today.length.toString().padStart(2,'0')}</strong><small>A little happiness, delivered</small></div><div><span>In the kitchen <Coffee size={17}/></span><strong>{active.length.toString().padStart(2,'0')}</strong><small>Waiting for your attention</small></div><div><span>Most loved <Heart size={17}/></span><strong className="top-name">{topItems[0]?.name||'Your next favourite'}</strong><small>{topItems[0]?`${topItems[0].quantity} served today`:'Complete an order to see your bestseller'}</small></div></div><div className="studio-nav">{[['Orders',LayoutDashboard],['Menu',Utensils],['Table QR',QrCode],['Settings',Settings]].map(([name,Icon])=><button className={tab===name?'selected':''} onClick={()=>setTab(name)} key={name}><Icon size={17}/>{name}{name==='Orders'&&active.length>0&&<span className="count">{active.length}</span>}</button>)}</div>
    {tab==='Orders'&&<><div className="panel-heading"><h2>What’s brewing</h2><div className="order-tools"><select aria-label="Filter orders" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>Active</option><option>All orders</option><option>Served</option><option>Rejected</option></select></div></div><div className="orders-grid">{(statusFilter==='Active'?active:orders.filter(o=>statusFilter==='All orders'||o.status===statusFilter.toLowerCase())).map(o=><article className="order-card" key={o.id}><button className="secondary" onClick={()=>openDetails(o.id)}>View order details</button><div className="order-heading"><h3>Table {String(o.table).padStart(2,'0')}</h3><span className={'status '+o.status}>{o.status}</span></div><p className="muted">#{o.id.slice(0,6).toUpperCase()} · {new Date(o.createdAt).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</p>{o.verification==='unverified'&&<div className="unverified"><MapPin size={13}/> Unverified · Confirm table before accepting</div>}<ul>{o.items.map(i=><li key={i.id}><span><b>{i.quantity}×</b> {i.name}</span><span>{money(i.quantity*i.price)}</span></li>)}</ul>{o.note&&<p className="order-note">“{o.note}”</p>}{o.phone&&<p className="muted">Phone {o.phone} {o.consent?'· Offers opted in':''}</p>}<div className="order-total"><span>Total</span><strong>{money(o.total)}</strong></div><div className="order-buttons">{o.status==='received'&&<><button className="secondary" onClick={()=>changeStatus(o.id,'rejected')}>Reject</button><button className="primary" onClick={()=>changeStatus(o.id,'preparing')}>Accept order <Check size={15}/></button></>}{o.status==='preparing'&&<button className="primary" onClick={()=>changeStatus(o.id,'served')}>Mark as served <Check size={15}/></button>}</div></article>)}</div>{!(statusFilter==='Active'?active:orders.filter(o=>statusFilter==='All orders'||o.status===statusFilter.toLowerCase())).length&&<div className="empty"><Coffee size={38}/><h3>A quiet moment, for now.</h3><p>Orders from your table QR codes appear here automatically.<br/>Keep this dashboard open while serving customers.</p><button className="secondary" onClick={()=>window.open(customerMenuUrl(location.origin,ownerSession()?.cafe?.slug||'sable-cafe',tables[0]||1),'_blank')}>Open customer menu <ArrowUpRight size={15}/></button></div>}</>}
    {tab==='Menu'&&<><div className="panel-heading"><h2>Your menu, your way</h2><button className="primary" onClick={()=>setEditor({name:'',description:'',price:'',category:'Coffee',available:true,veg:true,image:'',tag:''})}><Plus size={16}/> Add an item</button></div><div className="manage-menu">{menu.map(item=><div className="manage-row" key={item.id}><img src={item.image||'/icon.svg'} alt=""/><div><strong>{item.name}</strong><small>{item.category} · {money(item.price)}</small></div><button className={'availability '+(item.available?'available':'')} onClick={async()=>{try{if(supabaseConfigured){await saveMenuItem({...item,available:!item.available});await loadOwner();}else setMenu(current=>current.map(i=>i.id===item.id?{...i,available:!i.available}:i));}catch(error){setNotice(error.message);}}}>{item.available?'Available':'Sold out'}</button><button className="secondary" onClick={()=>setEditor({...item})}>Edit <ArrowUpRight size={14}/></button></div>)}</div></>}
    {tab==='Table QR'&&<div className="qr-layout"><div><span className="eyebrow">SCAN. PICK. ENJOY.</span><h2>Every table has<br/>a little connection.</h2><p>Choose a table and download its QR.<br/>Print it, pop it on the table, and let the good orders roll.</p><div className="table-setup"><label className="field">How many tables?<input type="number" min="1" max="300" value={tableCount} onChange={e=>setTableCount(e.target.value)}/></label><button type="button" className="secondary" disabled={tableBusy} onClick={addTables}>{tableBusy?'Saving…':'Add missing tables'}</button></div><label className="field">Registered table<select value={tables.includes(table)?table:''} disabled={!tables.length} onChange={e=>setTable(Number(e.target.value))}>{!tables.length&&<option value="">No tables added yet</option>}{tables.map(number=><option key={number} value={number}>Table {number}</option>)}</select></label><a className="primary" aria-disabled={!qr} href={qr||undefined} download={qr?`${ownerSession()?.cafe?.slug || 'cafe'}-table-${table}.png`:undefined}><Download size={17}/> Download QR</a><p className="muted">QR links use this website’s current address.<br/>For phone scanning, use a deployed HTTPS address or your computer’s LAN address.</p></div><div className="qr-card"><Coffee size={30}/><h2>{settings.name}</h2><span className="eyebrow">GOOD THINGS START WITH A SCAN</span>{qr&&<img src={qr} alt={`Menu QR code for table ${table}`}/>}<h3>Table {String(table).padStart(2,'0')}</h3><p>Scan to order.<br/>We’ll bring the happy to you.</p></div></div>}
    {tab==='Settings'&&<form className="settings-form" onSubmit={saveSettings}><div><h2>The little details</h2><p>Make ordering feel right for your café.</p><label className="field">Café name<input required maxLength={60} value={config.name} onChange={e=>setConfig({...config,name:e.target.value})}/></label><label className="check-field"><input type="checkbox" checked={config.phoneRequired} onChange={e=>setConfig({...config,phoneRequired:e.target.checked})}/> Require a mobile number with each order</label><div className="setting-rule"/><label className="check-field"><input type="checkbox" checked={config.locationEnabled} onChange={e=>setConfig({...config,locationEnabled:e.target.checked})}/> Check customer location before ordering</label><p className="muted">Denied or unavailable location is marked unverified. Staff should confirm the table. Coordinates are used for the check and are not saved with orders.</p><div className="two-fields"><label className="field">Café latitude<input type="number" step="any" min="-90" max="90" value={config.lat} onChange={e=>setConfig({...config,lat:e.target.value})}/></label><label className="field">Café longitude<input type="number" step="any" min="-180" max="180" value={config.lng} onChange={e=>setConfig({...config,lng:e.target.value})}/></label></div><button className="secondary" type="button" onClick={()=>{if(!navigator.geolocation)return setNotice('Location is unavailable in this browser.');navigator.geolocation.getCurrentPosition(p=>setConfig({...config,lat:p.coords.latitude,lng:p.coords.longitude}),()=>setNotice('Could not get your location. Enter coordinates manually.'));}}><MapPin size={15}/> Use my current location</button><label className="field">Allowed radius (metres)<input required type="number" min="10" max="2000" value={config.radius} onChange={e=>setConfig({...config,radius:e.target.value})}/></label><button className="primary" type="submit">Save preferences <Check size={16}/></button></div><aside className="setting-aside"><Sparkles size={26}/><h3>A thoughtful first impression.</h3><p>Keep your menu fresh, your prices clear, and your staff ready to greet every order.</p><div className="setting-rule"/><h3>Subscription</h3><p>{supabaseConfigured?'Your administrator manages trial and subscription dates in Supabase.':'Demo only. Production subscriptions need server-side expiry enforcement.'}</p>{!supabaseConfigured && <div className="trial-buttons">{[7,14].map(days=><button type="button" className="secondary" key={days} onClick={()=>{const next={...config,trialEnds:Date.now()+days*86400000};setConfig(next);setSettings(next);setNotice(`${days}-day demo trial started.`);}}>{days} days</button>)}</div>}<small>{config.trialEnds?`Trial ends ${new Date(config.trialEnds).toLocaleDateString()}`:'No demo trial is running.'}</small></aside></form>}
    {editor&&<div className="overlay" onClick={()=>{photoTask.current++;setPhotoBusy(false);setEditor(null);}}><form className="modal item-editor" onClick={e=>e.stopPropagation()} onSubmit={saveItem}><button type="button" className="modal-close icon-button" onClick={()=>setEditor(null)} aria-label="Close item editor"><X/></button><h2>{editor.id?'A little refresh.':'Something delicious.'}</h2><label className="field">Item name<input required maxLength={70} value={editor.name} onChange={e=>setEditor({...editor,name:e.target.value})}/></label><label className="field">Description<textarea maxLength={150} value={editor.description} onChange={e=>setEditor({...editor,description:e.target.value})}/></label><div className="two-fields"><label className="field">Price (₹)<input type="number" required min="1" max="100000" value={editor.price} onChange={e=>setEditor({...editor,price:e.target.value})}/></label><label className="field">Category<select value={editor.category} onChange={e=>setEditor({...editor,category:e.target.value})}>{categories.slice(1).map(c=><option key={c}>{c}</option>)}</select></label></div><label className="field">Upload item photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={uploadPhoto}/><small>{photoBusy?'Uploading photo…':'JPG, PNG or WebP · up to 5 MB'}</small></label>{editor.image&&<img className="item-photo-preview" src={editor.image} alt="Item photo preview"/>}<label className="field">Photo URL<input type="url" value={editor.image} onChange={e=>setEditor({...editor,image:e.target.value})} placeholder="https://…"/></label><label className="check-field"><input type="checkbox" checked={editor.veg} onChange={e=>setEditor({...editor,veg:e.target.checked})}/> Vegetarian</label><button className="primary" disabled={photoBusy}>Save menu item <Check size={16}/></button></form></div>}
  </main>;
}




