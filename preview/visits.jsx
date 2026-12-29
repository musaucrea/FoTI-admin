/**
 * The Visits page with made-up numbers, for looking at it without signing in:
 * npm run dev, then /preview/visits.html (?show=setup, ?show=error, ?show=empty).
 * The published portal is built from index.html only, so this is never in it.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import Sidebar from '../src/components/Sidebar';
import VisitsPage from '../src/pages/VisitsPage';
import '../src/index.css';

const show = new URLSearchParams(location.search).get('show');
const nothing = () => {};
const items = (pairs, share) => pairs.map(([name, count]) => ({ name, count: Math.max(1, Math.round(count * share)) }));

const load = async (days) => {
  if (show === 'setup') throw Object.assign(new Error('Not connected'), { setup: true, account: 'backend-account@example.com' });
  if (show === 'error') throw new Error('Google Analytics did not answer. Try again in a minute.');
  const empty = show === 'empty';
  const daily = Array.from({ length: days }, (_, i) => ({
    date: new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
    visitors: empty ? 0 : [6, 9, 4, 0, 11, 14, 8][i % 7] + Math.floor(i / 4),
  }));
  const visitors = daily.reduce((sum, d) => sum + d.visitors, 0);
  const list = (pairs) => (empty ? [] : items(pairs, visitors / 60));
  return {
    days, daily, now: empty ? 0 : 2,
    current: { visitors, visits: Math.round(visitors * 1.3), views: Math.round(visitors * 3.1) },
    previous: { visitors: Math.round(visitors * 0.7), visits: Math.round(visitors * 0.9), views: Math.round(visitors * 2) },
    pages: list([['/', 58], ['/kenya-itinerary', 41], ['/kenya-tour-circuits', 33], ['/is-nairobi-safe', 24], ['/kenya-tour-circuits/nairobi-to-mombasa-homestay-safari', 15], ['/app', 12]]),
    countries: list([['Kenya', 31], ['United States', 12], ['United Kingdom', 8], ['Germany', 5], ['(not set)', 2]]),
    sources: list([['google', 38], ['(direct)', 21], ['bing', 9], ['linkedin.com', 6], ['chatgpt.com', 3]]),
    devices: list([['mobile', 42], ['desktop', 16], ['tablet', 2]]),
  };
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <div className="layout">
    <Sidebar active="visits" onNavigate={nothing} onLogout={nothing} profile={{ role: 'admin', fullName: 'Preview' }} />
    <div className="main">
      <div className="topbar"><span className="topbar-title">Website Visits</span></div>
      <div className="page-content">
        <div className="alert" style={{ background: 'var(--gold-pale)', color: '#856404' }}>Preview with sample numbers. These are not real visitors.</div>
        <VisitsPage load={load} />
      </div>
    </div>
  </div>
);
