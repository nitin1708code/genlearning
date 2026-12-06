import React from 'react';
import Header from './Header.jsx';
import Footer from './Footer.jsx';

export default function PageShell({ active, children }) {
  return <><Header active={active} /><main className="page-content">{children}</main><Footer /></>;
}
