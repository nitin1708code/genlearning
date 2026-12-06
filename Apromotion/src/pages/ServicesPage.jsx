import React from 'react';
import PageShell from '../components/PageShell.jsx';
import Icon from '../components/Icon.jsx';
import SectionHeading from '../components/SectionHeading.jsx';
import { ServiceCategoryCards } from '../components/ServiceCards.jsx';
import PublishedServices from '../components/PublishedServices.jsx';

const steps = [
  ['01', 'Choose a service area', 'Browse the categories to find the right place to start.'],
  ['02', 'Tell us what you need', 'Share a few details so we understand what you’re looking for.'],
  ['03', 'We follow up', 'Our team reviews your request and responds with a useful next step.'],
];

export default function ServicesPage() {
  return <PageShell active="services"><section className="inner-hero services-hero"><span className="eyebrow">SERVICES THAT MOVE YOU FORWARD</span><h1>Find help for<br /><em>what matters to you.</em></h1><p>Browse service areas for learning, families, business growth, and everyday needs. Share what you’re looking for and we’ll help you take the next step.</p><div className="hero-actions"><a className="button button-white" href="#service-areas">Browse service areas <Icon name="arrow" size={18} /></a><a className="button button-ghost" href="/request">Ask for help</a></div><div className="services-hero-ornament"><span>01</span><i></i><span>FIND YOUR NEXT STEP</span></div></section>
    <section className="section service-directory" id="service-areas"><SectionHeading eyebrow="SERVICE DIRECTORY" title="Explore by what you need" text="Start with one of these areas. If you don’t see what you need, send us a request and tell us more." /><ServiceCategoryCards /><div className="published-services"><SectionHeading eyebrow="CURRENT LISTINGS" title="Available services" text="Published by the Apromotion team." /><PublishedServices /></div></section>
    <section className="process-section"><SectionHeading eyebrow="HOW IT WORKS" title="Three simple steps to get started" text="You bring the need. We’ll help with the connection." align="center" /><div className="process-grid">{steps.map(([number, title, text]) => <article className="process-card" key={number}><span className="process-number">{number}</span><div className="process-line"></div><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section className="service-callout"><div className="callout-mark"><Icon name="message" size={28} /></div><div><span className="eyebrow">CAN’T FIND THE RIGHT CATEGORY?</span><h2>Tell us in your own words.</h2><p>We’re happy to hear about the service or problem you want help with.</p></div><a className="button button-primary" href="/request">Make a request <Icon name="arrow" size={17} /></a></section>
  </PageShell>;
}
