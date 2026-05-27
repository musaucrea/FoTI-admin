import React, { useEffect, useState } from 'react';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

const STATUS_BADGE = {
  pending:   'badge-gold',
  confirmed: 'badge-blue',
  completed: 'badge-green',
  cancelled: 'badge-gray',
  refunded:  'badge-red',
};

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};
const fmtKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [filter, setFilter]     = useState('all');
  const [search, setSearch]     = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'bookings'));
      const raw  = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      // Enrich with tour + traveler names
      const enriched = await Promise.all(raw.map(async (b) => {
        const [tourSnap, userSnap] = await Promise.all([
          b.tourId   ? getDoc(doc(db, 'tours', b.tourId)).catch(() => null) : Promise.resolve(null),
          b.travelerId ? getDoc(doc(db, 'users', b.travelerId)).catch(() => null) : Promise.resolve(null),
        ]);
        return {
          ...b,
          tourTitle:    tourSnap?.data()?.title    || 'Unknown Tour',
          travelerName: userSnap?.data()?.fullName || 'Unknown Traveler',
        };
      }));

      setBookings(enriched);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const filtered = bookings.filter(b => {
    const matchFilter = filter === 'all' || b.status === filter;
    const matchSearch = !search ||
      b.tourTitle?.toLowerCase().includes(search.toLowerCase()) ||
      b.travelerName?.toLowerCase().includes(search.toLowerCase());
    return matchFilter && matchSearch;
  });

  const totalRevenue = bookings
    .filter(b => b.status === 'confirmed' || b.status === 'completed')
    .reduce((s, b) => s + (b.totalAmount || 0), 0);

  const counts = {
    all: bookings.length,
    pending: bookings.filter(b => b.status === 'pending').length,
    confirmed: bookings.filter(b => b.status === 'confirmed').length,
    completed: bookings.filter(b => b.status === 'completed').length,
    cancelled: bookings.filter(b => b.status === 'cancelled').length,
  };

  return (
    <div>
      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Total Bookings',  value: counts.all,       icon: '📅' },
          { label: 'Confirmed',       value: counts.confirmed,  icon: '✅' },
          { label: 'Completed',       value: counts.completed,  icon: '🏁' },
          { label: 'Total Revenue',   value: fmtKes(totalRevenue), icon: '💰' },
        ].map(c => (
          <div key={c.label} className="stat-card">
            <div className="stat-icon">{c.icon}</div>
            <div className="stat-label">{c.label}</div>
            <div className="stat-value" style={{ fontSize: 22 }}>{c.value}</div>
          </div>
        ))}
      </div>

      <div className="tabs">
        {['all','pending','confirmed','completed','cancelled'].map(s => (
          <button key={s} className={`tab${filter === s ? ' active' : ''}`} onClick={() => setFilter(s)}>
            {s.charAt(0).toUpperCase() + s.slice(1)} ({counts[s] ?? '—'})
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Bookings</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              className="search-input"
              placeholder="Search bookings…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <button className="btn btn-outline btn-sm" onClick={load}>↻</button>
          </div>
        </div>

        {loading
          ? <div className="loading-wrap"><div className="spinner" /></div>
          : filtered.length === 0
            ? (
              <div className="empty-state">
                <div className="empty-state-icon">📅</div>
                <div className="empty-state-text">No bookings yet</div>
                <p style={{ fontSize: 13, marginTop: 4 }}>Bookings will appear here once travelers start booking tours.</p>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Booking ID</th>
                      <th>Tour</th>
                      <th>Traveler</th>
                      <th>Guests</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Date</th>
                      <th>Tour Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(b => (
                      <tr key={b.id}>
                        <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{b.id.slice(0, 8)}…</td>
                        <td style={{ fontWeight: 600 }}>{b.tourTitle}</td>
                        <td>{b.travelerName}</td>
                        <td>{b.guestCount || 1}</td>
                        <td style={{ fontWeight: 600 }}>{fmtKes(b.totalAmount)}</td>
                        <td><span className={`badge ${STATUS_BADGE[b.status] || 'badge-gray'}`}>{b.status}</span></td>
                        <td>{fmtDate(b.createdAt)}</td>
                        <td>{b.tourDate ? fmtDate(b.tourDate) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        }
      </div>
    </div>
  );
}
