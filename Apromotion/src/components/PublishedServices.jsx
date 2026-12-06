import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

export default function PublishedServices() {
  const [services, setServices] = useState([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/public/services').then(response => response.ok ? response.json() : Promise.reject()).then(data => { if (active) setServices(data.services || []); }).catch(() => {}).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  if (!loaded || !services.length) return <div className="published-empty"><span className="published-empty-icon"><Icon name="spark" size={21} /></span><div><b>{loaded ? 'New services are on the way' : 'Loading available services'}</b><p>{loaded ? 'Our service directory is growing. Send us a request and we’ll help you look.' : 'Please wait while we load the latest listings.'}</p></div>{loaded && <a href="/request">Ask us to find a service <Icon name="arrow" size={16} /></a>}</div>;
  return <div className="published-service-grid">{services.map((service, index) => <article className="published-service-card" key={service.id}><span className="published-service-number">{String(index + 1).padStart(2, '0')}</span><span className="service-tag">{service.category || 'FEATURED SERVICE'}</span><h3>{service.name}</h3><p>{service.description}</p><a href={`/request?service=${encodeURIComponent(service.name)}`}>Ask about this service <Icon name="arrow" size={16} /></a></article>)}</div>;
}
