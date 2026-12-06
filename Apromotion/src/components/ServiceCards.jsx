import React from 'react';
import Icon from './Icon.jsx';

export const serviceCategories = [
  { icon: 'grid', tag: 'LEARN & PLAY', title: 'Chess and learning', text: 'Find chess learning, coaching, and educational support for curious learners.' },
  { icon: 'users', tag: 'FAMILY & SCHOOL', title: 'For parents and students', text: 'Explore services designed around family needs, learning goals, and student growth.' },
  { icon: 'spark', tag: 'BUSINESS SUPPORT', title: 'Digital growth', text: 'Discover online services that can help your business reach the right audience.' },
  { icon: 'bag', tag: 'EVERYDAY NEEDS', title: 'Useful local services', text: 'Tell us what you need and we’ll help you find a suitable service provider.' },
];

export function ServiceCategoryCards({ compact = false }) {
  return <div className={`service-card-grid${compact ? ' service-card-grid-compact' : ''}`}>{serviceCategories.map((service, index) => <article className="service-card" key={service.title}><div className="service-card-top"><span className="service-icon"><Icon name={service.icon} size={21} /></span><span className="service-number">0{index + 1}</span></div><span className="service-tag">{service.tag}</span><h3>{service.title}</h3><p>{service.text}</p><a href={`/request?interest=${encodeURIComponent(service.title)}`}>Explore this area <Icon name="arrow" size={16} /></a></article>)}</div>;
}
