import React from 'react';
import PageShell from '../components/PageShell.jsx';
import Icon from '../components/Icon.jsx';
import SectionHeading from '../components/SectionHeading.jsx';

const offerTypes = [
  { icon: 'bag', label: 'SERVICE SPOTLIGHT', title: 'Helpful services', text: 'Discover useful services and tell us what kind of support would help you most.' },
  { icon: 'users', label: 'COMMUNITY PICKS', title: 'For your audience', text: 'We’re shaping opportunities around learners, parents, businesses, and local communities.' },
  { icon: 'spark', label: 'NEW OPPORTUNITIES', title: 'Fresh discoveries', text: 'As our service directory grows, this page will share new finds and updates.' },
];

export default function OffersPage() {
  return <PageShell active="offers"><section className="inner-hero offers-hero"><span className="eyebrow">OFFERS · UPDATES · OPPORTUNITIES</span><h1>Good things are<br /><em>worth sharing.</em></h1><p>Apromotion is growing a board of useful services and opportunities. Explore what’s coming, or tell us what you’d like to see here.</p><a className="button button-white" href="/request">Suggest something useful <Icon name="arrow" size={18} /></a><div className="offer-hero-stamp"><Icon name="spark" size={32} /><span>DISCOVER<br />WHAT’S NEXT</span></div></section>
    <section className="section offers-content"><SectionHeading eyebrow="WHAT YOU’LL FIND HERE" title="A place for useful discoveries" text="We’re preparing a thoughtful collection of services and offers. Here are the kinds of things we’re working toward." /><div className="offer-type-grid">{offerTypes.map(item => <article className="offer-type-card" key={item.title}><span className="offer-type-icon"><Icon name={item.icon} size={22} /></span><span className="eyebrow">{item.label}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div><div className="offer-notice"><span className="notice-spark"><Icon name="spark" /></span><div><b>New offers are on the way</b><p>Have a service or opportunity you think belongs here? Send us a note and we’ll review it.</p></div><a href="/request">Share an idea <Icon name="arrow" size={16} /></a></div></section>
    <section className="bottom-cta"><div><span className="eyebrow">LOOKING FOR SOMETHING SPECIFIC?</span><h2>We can help you look.</h2><p>Describe what you’re searching for and let our team follow up.</p></div><a className="button button-primary" href="/request">Tell us what you need <Icon name="arrow" size={18} /></a></section>
  </PageShell>;
}
