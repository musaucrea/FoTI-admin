/**
 * Website visitors, from Google Analytics through the backend
 * (lib/routes/site-visits.js in the FoTI-Tours repo). Only visitors who accept
 * the cookie notice are counted.
 */
import React, { useEffect, useState } from 'react';
import { auth } from '../firebase';
import { OTP_BACKEND } from '../config';

const PERIODS = [
  { days: 1,  label: 'Today',        previous: 'yesterday' },
  { days: 7,  label: 'Last 7 days',  previous: 'in the 7 days before' },
  { days: 28, label: 'Last 28 days', previous: 'in the 28 days before' },
];

const loadVisits = async (days) => {
  const token = await auth.currentUser.getIdToken();
  const res = await fetch(`${OTP_BACKEND}/api/gateway?action=site-visits&days=${days}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Could not load the visitor numbers.'), data);
  return data;
};

const num = (n) => Number(n || 0).toLocaleString('en-KE');
const fmtDay = (date) => new Date(`${date}T00:00:00Z`)
  .toLocaleDateString('en-KE', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const pageName = (path) => (path === '/' ? 'Home page' : path);
const placeName = (name) => (name === '(not set)' || !name ? 'Unknown' : name);
const sourceName = (name) => ({ '(direct)': 'Direct or unknown', '(not set)': 'Unknown' }[name] || name);
const deviceName = (name) => name.charAt(0).toUpperCase() + name.slice(1);

function Stat({ label, value, sub }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{num(value)}</div>
      <div className="stat-sub">{sub}</div>
    </div>
  );
}

function DailyChart({ daily }) {
  const [active, setActive] = useState(null);
  const highest = Math.max(...daily.map((d) => d.visitors), 1);
  // Whole-number gridlines only: there is no such thing as half a visitor.
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((s) => highest / s <= 4) || Math.ceil(highest / 4);
  const max = Math.ceil(highest / step) * step;
  const lines = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const every = Math.ceil(daily.length / 7);
  const shown = active === null ? null : daily[active];

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <div className="card-header"><span className="card-title">Visitors each day</span></div>
      <div className="card-body">
        <div style={{ position: 'relative', height: 200, marginLeft: 36 }} onMouseLeave={() => setActive(null)}>
          {lines.map((value) => (
            <div key={value} style={{ position: 'absolute', left: 0, right: 0, bottom: `${(value / max) * 100}%`, borderTop: '1px solid var(--border)' }}>
              <span style={{ position: 'absolute', right: '100%', top: -9, marginRight: 8, fontSize: 11, color: 'var(--text-muted)' }}>{num(value)}</span>
            </div>
          ))}
          <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
            {daily.map((d, i) => (
              <div
                key={d.date}
                tabIndex={0}
                role="img"
                aria-label={`${fmtDay(d.date)}: ${num(d.visitors)} visitors`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: '0 1px', outline: 'none' }}
              >
                <div style={{
                  width: '100%', maxWidth: 24, height: `${(d.visitors / max) * 100}%`,
                  background: 'var(--green-mid)', borderRadius: '4px 4px 0 0',
                  opacity: active === null || active === i ? 1 : 0.45,
                }} />
              </div>
            ))}
          </div>
          {shown && (
            <div style={{
              position: 'absolute', bottom: '100%', marginBottom: 4, pointerEvents: 'none', whiteSpace: 'nowrap',
              left: `${((active + 0.5) / daily.length) * 100}%`,
              transform: `translateX(${active < daily.length / 4 ? '-10%' : active > (daily.length * 3) / 4 ? '-90%' : '-50%'})`,
              background: 'var(--text)', color: '#fff', borderRadius: 6, padding: '4px 10px', fontSize: 12,
            }}>
              <strong>{num(shown.visitors)}</strong> on {fmtDay(shown.date)}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', marginLeft: 36, marginTop: 6 }}>
          {daily.map((d, i) => (
            <span key={d.date} style={{ flex: 1, width: 0, display: 'flex', justifyContent: 'center', whiteSpace: 'nowrap', fontSize: 11, color: 'var(--text-muted)' }}>
              {(daily.length - 1 - i) % every === 0 ? fmtDay(d.date) : ''}
            </span>
          ))}
        </div>
        <details style={{ marginTop: 14, fontSize: 13 }}>
          <summary style={{ cursor: 'pointer', color: 'var(--text-muted)' }}>Show as a table</summary>
          <table style={{ marginTop: 8 }}>
            <thead><tr><th>Day</th><th>Visitors</th></tr></thead>
            <tbody>{[...daily].reverse().map((d) => <tr key={d.date}><td>{fmtDay(d.date)}</td><td>{num(d.visitors)}</td></tr>)}</tbody>
          </table>
        </details>
      </div>
    </div>
  );
}

function BarList({ title, unit, items, name }) {
  const max = Math.max(...items.map((item) => item.count), 1);
  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">{title}</span>
        <span className="stat-sub">{unit}</span>
      </div>
      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {items.length === 0 && <span className="stat-sub">Nothing counted in this period.</span>}
        {items.map((item) => (
          <div key={item.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
              <span style={{ overflowWrap: 'anywhere' }}>{name(item.name)}</span>
              <strong>{num(item.count)}</strong>
            </div>
            <div style={{ height: 6, marginTop: 4, width: `${(item.count / max) * 100}%`, minWidth: 3, background: 'var(--green-mid)', borderRadius: '0 4px 4px 0' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function VisitsPage({ load = loadVisits }) {
  const [days, setDays]       = useState(7);
  const [attempt, setAttempt] = useState(0);
  const [data, setData]       = useState(null);
  const [error, setError]     = useState(null);

  useEffect(() => {
    let current = true; // a slow answer must not replace a newer choice
    setData(null);
    setError(null);
    load(days)
      .then((result) => current && setData(result))
      .catch((err) => current && setError(err));
    return () => { current = false; };
  }, [days, attempt, load]);

  const period = PERIODS.find((p) => p.days === days);
  const before = (key) => `${num(data.previous[key])} ${period.previous}`;

  return (
    <div>
      <div className="tabs">
        {PERIODS.map((p) => (
          <button key={p.days} className={`tab${days === p.days ? ' active' : ''}`} aria-pressed={days === p.days} onClick={() => setDays(p.days)}>
            {p.label}
          </button>
        ))}
      </div>

      {!data && !error && <div className="loading-wrap"><div className="spinner" /></div>}

      {error && (
        <div className="card">
          <div className="card-body">
            <div className="section-title">{error.setup ? 'Connect Google Analytics' : 'Could not load the numbers'}</div>
            {error.setup ? (
              <ol style={{ paddingLeft: 20, marginBottom: 16, lineHeight: 1.9 }}>
                <li>In Google Cloud, open the project foti-tours-90bba and turn on the “Google Analytics Data API”.</li>
                <li>
                  In Google Analytics, open Admin, then Property access management, and add this address as a Viewer:{' '}
                  <strong style={{ overflowWrap: 'anywhere' }}>{error.account}</strong>
                </li>
                <li>Wait a few minutes, then try again.</li>
              </ol>
            ) : <p style={{ marginBottom: 16 }}>{error.message}</p>}
            <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </div>
        </div>
      )}

      {data && (
        <>
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
            <Stat label="On the site now" value={data.now} sub="In the last 30 minutes" />
            <Stat label="Visitors" value={data.current.visitors} sub={before('visitors')} />
            <Stat label="Visits" value={data.current.visits} sub={before('visits')} />
            <Stat label="Pages opened" value={data.current.views} sub={before('views')} />
          </div>

          {days > 1 && <DailyChart daily={data.daily} />}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 20, alignItems: 'start' }}>
            <BarList title="Top pages" unit="Times opened" items={data.pages} name={pageName} />
            <BarList title="Where they came from" unit="Visits" items={data.sources} name={sourceName} />
            <BarList title="Countries" unit="Visitors" items={data.countries} name={placeName} />
            <BarList title="Devices" unit="Visitors" items={data.devices} name={deviceName} />
          </div>

          <p className="stat-sub" style={{ marginTop: 20 }}>
            Only people who accept the cookie notice on book.foundationsoftourism.com are counted, so real numbers are higher.
            The Android app is not included. Today’s numbers can still change.
          </p>
        </>
      )}
    </div>
  );
}
