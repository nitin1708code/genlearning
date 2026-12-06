import React, { useState } from 'react';
import Brand from './Brand.jsx';
import Icon from './Icon.jsx';

const links = [
  { href: '/', label: 'Home', key: 'home' },
  { href: '/services', label: 'Services', key: 'services' },
  { href: '/offers', label: 'Offers', key: 'offers' },
  { href: '/request', label: 'Request help', key: 'request' },
];

export default function Header({ active = 'home' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <header className={`site-header${menuOpen ? ' menu-open' : ''}`}><div className="site-header-inner"><Brand /><nav className="main-nav" aria-label="Main navigation">{links.map(link => <a key={link.key} className={`${active === link.key ? 'nav-active ' : ''}${link.key === 'services' ? 'nav-services' : ''}`} href={link.href}>{link.label}</a>)}</nav><div className="header-actions"><a className="nav-request" href="/request"><Icon name="message" size={17} /> Tell us what you need</a><a className="header-cart" href="/request" aria-label="Send us a request"><Icon name="cart" /></a><a className="workspace-link" href="/admin"><Icon name="lock" size={15} /> Workspace</a><button className="menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}><span></span><span></span><span></span></button></div></div></header>;
}
