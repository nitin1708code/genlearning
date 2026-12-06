import React from 'react';
import Brand from './Brand.jsx';
import Icon from './Icon.jsx';

const footerLinks = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/services', label: 'Services', icon: 'grid' },
  { href: '/offers', label: 'Offers', icon: 'spark' },
  { href: '/request', label: 'Request help', icon: 'message' },
  { href: '/admin', label: 'Admin workspace', icon: 'lock' },
];

export default function Footer() {
  return <footer className="site-footer"><div className="footer-top"><div className="footer-about"><Brand light /><p>Discover useful services, find new opportunities, and connect with the people who can help.</p><div className="footer-contact-note"><Icon name="whatsapp" size={19} /><span>Service requests are reviewed by our team</span></div></div><div className="footer-navigation"><h2>Explore Apromotion</h2><nav aria-label="Footer navigation">{footerLinks.map(link => <a key={link.label} href={link.href}><Icon name={link.icon} size={16} />{link.label}</a>)}</nav></div><div className="footer-promise"><span className="footer-promise-icon"><Icon name="shield" size={21} /></span><h2>Useful connections. Clear follow-up.</h2><p>Share what you need and our team will review your request.</p><a href="/request">Tell us what you need <Icon name="arrow" size={16} /></a></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Apromotion · Discover · Connect</span><span>Built to help people find their next useful service.</span><a href="/admin">Admin sign in <Icon name="lock" size={13} /></a></div></footer>;
}
