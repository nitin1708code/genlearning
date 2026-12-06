import React from 'react';

export default function Brand({ light = false }) {
  return <a className={`brand-lockup${light ? ' brand-lockup-light' : ''}`} href="/" aria-label="Apromotion home"><span className="brand-symbol">A</span><span>Apromotion</span></a>;
}
