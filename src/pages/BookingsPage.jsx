import React, { useEffect, useState } from 'react';
import { collection, getDocs, doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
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
  const [bookings, setBookings]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [filter, setFilter]       = useState('all');
  const [search, setSearch]       = useState('');
  const [actionId, setActionId]   = useState(null);
  const [detailModal, setDetailModal] = useState(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'bookings'));
      const raw  = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const enriched = await Promise.all(raw.map(async (b) => {
        const [tourSnap, userSnap] = await Promise.all([
          b.tourId     ? getDoc(doc(db, 'tours', b.tourId)).catch(() => null) : null,
          b.travelerId ? getDoc(doc(db, 'users', b.travelerId)).catch(() => null) : null,
        ]);
        return {
          ...b,
          tourTitle:    tourSnap?.data()?.title    || 'Unknown Tour',
          travelerName: userSnap?.data()?.fullName || 'Unknown Traveler',
          travelerEmail:userSnap?.data()?.email    || '',
        };
      }));

      // Sort by createdAt desc
      enriched.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setBookings(enriched);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const confirmPayment = async (booking) => {
    if (!window.confirm(`Confirm M-Pesa payment for ${booking.travelerName}?\n\nAmount: ${fmtKes(booking.grossAmount || booking.totalAmount)}\nM-Pesa code: ${booking.mpesaCode || '—'}`)) return;
    setActionId(booking.id);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: 'confirmed',
        paymentVerifiedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, status: 'confirmed' } : b));
    } catch (err) { alert(err.message); }
    finally { setActionId(null); }
  };

  const cancelBooking = async (booking) => {
    if (!window.confirm(`Cancel booking for ${booking.travelerName}? This cannot be undone.`)) return;
    setActionId(booking.id);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, status: 'cancelled' } : b));
    } catch (err) { alert(err.message); }
    finally { setActionId(null); }
  };

  const filtered = bookings.filter(b => {
    const matchFilter = filter === 'all' || b.status === filter;
    const matchSearch = !search ||
      b.tourTitle?.toLowerCase().includes(search.toLowerCase()) ||
      b.travelerName?.toLowerCase().includes(search.toLowerCase()) ||
      b.mpesaCode?.toLowerCase().includes(search.toLowerCase());
    return matchFilter && matchSearch;
  });

  const totalRevenue = bookings
    .filter(b => b.status === 'confirmed' || b.status === 'completed')
    .reduce((s, b) => s + (b.grossAmount || b.totalAmount || 0), 0);

  const pendingPaymentCount = bookings.filter(b => b.status === 'pending').length;

  const counts = {
    all: bookings.length,
    pending:   bookings.filter(b => b.status === 'pending').length,
    confirmed: bookings.filter(b => b.status === 'confirmed').length,
    completed: bookings.filter(b => b.status === 'completed').length,
    cancelled: bookings.filter(b => b.status === 'cancelled').length,
  };

  return (
    <div>
      {/* Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Total Bookings', value: counts.all,              icon: '📅' },
          { label: 'Pending Payment',value: pendingPaymentCount,      icon: '⏳', highlight: pendingPaymentCount > 0 },
          { label: 'Confirmed',      value: counts.confirmed,         icon: '✅' },
          { label: 'Revenue',        value: fmtKes(totalRevenue),     icon: '💰' },
        ].map(c => (
          <div key={c.label} className="stat-card" style={c.highlight ? { borderColor: 'var(--gold)', borderWidth: 2 } : {}}>
            <div className="stat-icon">{c.icon}</div>
            <div className="stat-label">{c.label}</div>
            <div className="stat-value" style={{ fontSize: 22 }}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Pending payment alert */}
      {pendingPaymentCount > 0 && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--gold)', borderWidth: 2, background: '#FFFBEB' }}>
          <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 20 }}>⏳</span>
            <div>
              <strong>{pendingPaymentCount} booking{pendingPaymentCount > 1 ? 's' : ''} need M-Pesa payment confirmation</strong>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Check your M-Pesa Paybill statement and confirm each payment below.
              </div>
            </div>
            <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setFilter('pending')}>
              View pending →
            </button>
          </div>
        </div>
      )}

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
              placeholder="Search tour, traveler, M-Pesa code…"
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
                <div className="empty-state-text">No bookings found</div>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Booking Ref</th>
                      <th>Tour</th>
                      <th>Traveler</th>
                      <th>Guests</th>
                      <th>Amount</th>
                      <th>M-Pesa Code</th>
                      <th>Status</th>
                      <th>Tour Date</th>
                      <th>Booked</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(b => {
                      const busy = actionId === b.id;
                      return (
                        <tr key={b.id} style={b.status === 'pending' ? { background: '#FFFBEB' } : {}}>
                          <td style={{ fontFamily: 'monospace', fontSize: 11 }}>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ fontFamily: 'monospace', fontSize: 10, padding: '2px 6px' }}
                              onClick={() => setDetailModal(b)}
                              title="View details"
                            >
                              {(b.bookingRef || b.id).slice(0, 10)}…
                            </button>
                          </td>
                          <td style={{ fontWeight: 600, maxWidth: 160 }}>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.tourTitle}</div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{b.travelerName}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{b.travelerEmail}</div>
                          </td>
                          <td>{b.numPeople || b.guestCount || 1}</td>
                          <td style={{ fontWeight: 600 }}>{fmtKes(b.grossAmount || b.totalAmount)}</td>
                          <td>
                            {b.mpesaCode
                              ? <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 600, color: 'var(--green-mid)' }}>{b.mpesaCode}</span>
                              : <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
                            }
                          </td>
                          <td><span className={`badge ${STATUS_BADGE[b.status] || 'badge-gray'}`}>{b.status}</span></td>
                          <td>{b.tourDate ? fmtDate(b.tourDate) : '—'}</td>
                          <td>{fmtDate(b.createdAt)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 4 }}>
                              {b.status === 'pending' && (
                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => confirmPayment(b)}
                                  disabled={busy}
                                  title="Confirm M-Pesa payment"
                                >
                                  {busy ? '…' : '✅ Confirm Payment'}
                                </button>
                              )}
                              {(b.status === 'pending' || b.status === 'confirmed') && (
                                <button
                                  className="btn btn-sm"
                                  style={{ background: 'var(--danger-pale)', color: 'var(--danger)', border: '1px solid var(--danger-pale)' }}
                                  onClick={() => cancelBooking(b)}
                                  disabled={busy}
                                  title="Cancel booking"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
        }
      </div>

      {/* Detail Modal */}
      {detailModal && (
        <div className="modal-backdrop" onClick={() => setDetailModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-title">📋 Booking Details</div>
            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
              {[
                ['Booking Ref',  detailModal.bookingRef || detailModal.id],
                ['Tour',         detailModal.tourTitle],
                ['Traveler',     `${detailModal.travelerName} (${detailModal.travelerEmail})`],
                ['Guests',       detailModal.numPeople || detailModal.guestCount || 1],
                ['Amount',       fmtKes(detailModal.grossAmount || detailModal.totalAmount)],
                ['M-Pesa Code',  detailModal.mpesaCode || '—'],
                ['Status',       detailModal.status],
                ['Tour Date',    detailModal.tourDate ? fmtDate(detailModal.tourDate) : '—'],
                ['Booked On',    fmtDate(detailModal.createdAt)],
              ].map(([label, value]) => (
                <tr key={label} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 0', color: 'var(--text-muted)', width: 130 }}>{label}</td>
                  <td style={{ padding: '8px 0', fontWeight: label === 'M-Pesa Code' ? 700 : 400, fontFamily: label === 'M-Pesa Code' || label === 'Booking Ref' ? 'monospace' : 'inherit' }}>{value}</td>
                </tr>
              ))}
            </table>
            <div className="modal-actions" style={{ marginTop: 20 }}>
              {detailModal.status === 'pending' && (
                <button
                  className="btn btn-primary"
                  onClick={() => { confirmPayment(detailModal); setDetailModal(null); }}
                >
                  ✅ Confirm Payment
                </button>
              )}
              <button className="btn btn-outline" onClick={() => setDetailModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
