import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase';

const fmtTime = (ts) => {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleString('en-KE', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
};

const TYPE_CONFIG = {
  user:    { color: '#2D6A4F', bg: '#D8F3DC', icon: '👤', label: 'User' },
  tour:    { color: '#92400E', bg: '#FEF3C7', icon: '🗺️',  label: 'Tour' },
  booking: { color: '#1E40AF', bg: '#DBEAFE', icon: '📅', label: 'Booking' },
  review:  { color: '#6B21A8', bg: '#F3E8FF', icon: '⭐', label: 'Review' },
  message: { color: '#0F766E', bg: '#CCFBF1', icon: '💬', label: 'Message' },
};

export default function ActivityPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState('all');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const [userSnap, tourSnap, bookSnap, reviewSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'tours')),
        getDocs(collection(db, 'bookings')).catch(() => ({ docs: [] })),
        getDocs(collection(db, 'reviews')).catch(() => ({ docs: [] })),
      ]);

      const all = [
        ...userSnap.docs.map(d => {
          const p = d.data();
          return {
            id: d.id, type: 'user',
            title: `New ${p.role} registered`,
            detail: `${p.fullName || p.email} · ${p.role}${p.university ? ` · ${p.university}` : ''}`,
            ts: p.createdAt,
          };
        }),
        ...tourSnap.docs.flatMap(d => {
          const t = d.data();
          const events = [];
          if (t.createdAt) events.push({
            id: d.id + '_created', type: 'tour',
            title: `Tour draft created`,
            detail: `"${t.title || 'Untitled'}" — ${t.status}`,
            ts: t.createdAt,
          });
          if (t.submittedAt) events.push({
            id: d.id + '_submitted', type: 'tour',
            title: `Tour submitted for approval`,
            detail: `"${t.title || 'Untitled'}"`,
            ts: t.submittedAt,
          });
          if (t.approvedAt) events.push({
            id: d.id + '_approved', type: 'tour',
            title: `Tour approved ✅`,
            detail: `"${t.title || 'Untitled'}" is now live`,
            ts: t.approvedAt,
          });
          return events;
        }),
        ...bookSnap.docs.map(d => {
          const b = d.data();
          return {
            id: d.id, type: 'booking',
            title: `New booking — ${b.status}`,
            detail: `KES ${Number(b.totalAmount || 0).toLocaleString()} · ${b.guestCount || 1} guests`,
            ts: b.createdAt,
          };
        }),
        ...reviewSnap.docs.map(d => {
          const r = d.data();
          return {
            id: d.id, type: 'review',
            title: `Review submitted`,
            detail: `${'⭐'.repeat(Math.min(r.rating || 5, 5))} — "${(r.comment || '').slice(0, 60)}"`,
            ts: r.createdAt,
          };
        }),
      ]
        .filter(e => e.ts)
        .sort((a, b) => (b.ts?.seconds ?? 0) - (a.ts?.seconds ?? 0));

      setEvents(all);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const filtered = events.filter(e => filter === 'all' || e.type === filter);

  return (
    <div>
      <div className="tabs">
        {['all','user','tour','booking','review'].map(t => (
          <button key={t} className={`tab${filter === t ? ' active' : ''}`} onClick={() => setFilter(t)}>
            {TYPE_CONFIG[t]?.icon || '🔍'} {t.charAt(0).toUpperCase() + t.slice(1)}
            {t !== 'all' && ` (${events.filter(e => e.type === t).length})`}
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Platform Activity Log</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="badge badge-gray">{filtered.length} events</span>
            <button className="btn btn-outline btn-sm" onClick={load}>↻ Refresh</button>
          </div>
        </div>

        {loading
          ? <div className="loading-wrap"><div className="spinner" /></div>
          : filtered.length === 0
            ? (
              <div className="empty-state">
                <div className="empty-state-icon">⚡</div>
                <div className="empty-state-text">No activity yet</div>
              </div>
            )
            : (
              <div style={{ padding: '0 20px' }}>
                {filtered.map((e) => {
                  const cfg = TYPE_CONFIG[e.type] || {};
                  return (
                    <div key={e.id} style={{
                      display: 'flex', gap: 14, padding: '14px 0',
                      borderBottom: '1px solid var(--border)',
                    }}>
                      {/* Icon bubble */}
                      <div style={{
                        width: 36, height: 36, borderRadius: '50%',
                        background: cfg.bg || '#F3F4F6',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 16, flexShrink: 0,
                      }}>
                        {cfg.icon}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <span style={{ fontWeight: 600, fontSize: 13 }}>{e.title}</span>
                            <span className={`badge`} style={{
                              marginLeft: 8, fontSize: 10,
                              background: cfg.bg, color: cfg.color,
                              padding: '2px 7px',
                            }}>{cfg.label}</span>
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap', marginLeft: 12 }}>
                            {fmtTime(e.ts)}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{e.detail}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
        }
      </div>
    </div>
  );
}
