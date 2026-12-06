import React from 'react';
import HomePage from './HomePage.jsx';
import ServicesPage from './ServicesPage.jsx';
import OffersPage from './OffersPage.jsx';
import RequestPage from './RequestPage.jsx';

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  if (path === '/services') return <ServicesPage />;
  if (path === '/offers') return <OffersPage />;
  if (path === '/request') return <RequestPage />;
  return <HomePage />;
}
