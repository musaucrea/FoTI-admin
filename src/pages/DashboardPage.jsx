import React, { useEffect, useState, useCallback } from 'react';
import {
  collection, getDocs, query, where, doc, updateDoc,
  serverTimestamp, onSnapshot, getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';

const fmtTime = (ts) => {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  const diff = Date.now() - d;
  if (diff < 60000)    return 'just now';
  if (diff < 3600000)  return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return d.toLocaleDateString('en-KE');
};

const fmtKes  = (n) => `KES ${Number(n || 0).toLocaleString()}`;
const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};

const ACTIVITY_COLORS = {
  user: '#2D6A4F', tour: '#D4A017', booking: '#2563EB', review: '#7C3AED',
};

export default function DashboardPage({ onPendingCount }) {
  const [stats, setStats]           = useState(null);
  const [activity, setActivity]     = useState([]);
  const [pendingTours, setPendingTours] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [modal, setModal]           = useState(null); // { tour, type }
  const [feedback, setFeedback]     = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadStats();
    // Real-time listener for pending tours — updates sidebar badge + approval list
    const unsub = onSnapshot(
      query(collection(db, 'tours'), where('status', '==', 'pending')),
      async (snap) => {
        onPendingCount(snap.size);
        const tours = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        // Enrich with student name
        const enriched = await Promise.all(tours.map(async (t) => {
          if (!t.studentId) return { ...t, studentName: 'Unknown' };
          try {
            const u = await getDoc(doc(db, 'users', t.studentId));
            return { ...t, studentName: u.data()?.fullName || 'Unknown' };
          } catch { return { ...t, studentName: 'Unknown' }; }
        }));
        setPendingTours(enriched);
      },
    );
    return unsub;
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      const [userSnap, tourSnap, bookSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'tours')),
        getDocs(collection(db, 'bookings')).catch(() => ({ docs: [] })),
      ]);

      const users    = userSnap.docs.map(d => d.data());
      const tours    = tourSnap.docs.map(d => d.data());
      const bookings = bookSnap.docs.map(d => d.data());
      const revenue  = bookings
        .filter(b => b.status === 'confirmed' || b.status === 'completed')
        .reduce((s, b) => s + (b.totalAmount || 0), 0);

      setStats({
        totalUsers:    users.length,
        students:      users.filter(u => u.role === 'student').length,
        travelers:     users.filter(u => u.role === 'traveler').length,
        unverified:    users.filter(u => u.role === 'student' && !u.isVerified).length,
        totalTours:    tours.length,
        pendingTours:  tours.filter(t => t.status === 'pending').length,
        approvedTours: tours.filter(t => t.status === 'approved').length,
        draftTours:    tours.filter(t => t.status === 'draft').length,
        rejectedTours: tours.filter(t => t.status === 'rejected').length,
        totalBookings: bookings.length,
        revenue,
      });

      const recent = [
        ...userSnap.docs.map(d => ({
          type: 'user', id: d.id,
          text: `New ${d.data().role}: ${d.data().fullName || d.data().email}`,
          ts: d.data().createdAt,
        })),
        ...tourSnap.docs.map(d => ({
          type: 'tour', id: d.id,
          text: `Tour "${d.data().title || 'Untitled'}" — ${d.data().status}`,
          ts: d.data().updatedAt || d.data().createdAt,
        })),
        ...bookSnap.docs.map(d => ({
          type: 'booking', id: d.id,
          text: `Booking ${d.data().status} — ${fmtKes(d.data().totalAmount)}`,
          ts: d.data().createdAt,
        })),
      ]
        .filter(a => a.ts)
        .sort((a, b) => (b.ts?.seconds ?? 0) - (a.ts?.seconds ?? 0))
        .slice(0, 15);

      setActivity(recent);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openModal = (tour, type) => { setModal({ tour, type }); setFeedback(''); };
  const closeModal = () => { setModal(null); setFeedback(''); };

  const handleApprove = async () => {
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'tours', modal.tour.id), {
        status: 'approved',
        approvedBy: auth.currentUser.uid,
        approvalFeedback: feedback,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      closeModal();
      loadStats();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const handleReject = async () => {
    if (!feedback.trim()) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'tours', modal.tour.id), {
        status: 'rejected',
        reviewedBy: auth.currentUser.uid,
        rejectionReason: feedback,
        updatedAt: serverTimestamp(),
      });
      closeModal();
      loadStats();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  if (loading) return <div className="loading-wrap"><div className="spinner" /></div>;

  return (
    <div>
      {/* Stat cards */}
      <div className="stats-grid">
        <StatCard icon="👥" label="Total Users"      value={stats.totalUsers}
          sub={`${stats.students} students · ${stats.travelers} travelers`} />
        <StatCard icon="🗺️"  label="Total Tours"     value={stats.totalTours}
          sub={`${stats.approvedTours} live · ${stats.pendingTours} pending`}
          highlight={stats.pendingTours > 0} />
        <StatCard icon="📅" label="Total Bookings"   value={stats.totalBookings} sub="All time" />
        <StatCard icon="💰" label="Platform Revenue" value={fmtKes(stats.revenue)}
          sub="Confirmed & completed" color="var(--green)" />
      </div>

      {/* ── PENDING APPROVALS ── */}
      {pendingTours.length > 0 && (
        <div className="card" style={{ marginBottom: 24, borderColor: 'var(--gold)', borderWidth: 2 }}>
          <div className="card-header" style={{ background: '#FFFBEB' }}>
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              ⏳ Pending Approvals
              <span className="badge badge-gold">{pendingTours.length}</span>
            </span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Review and approve or reject each tour</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tour</th>
                  <th>Student</th>
                  <th>Price</th>
                  <th>Category</th>
                  <th>Submitted</th>
                  <th>Media</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingTours.map(t => (
                  <tr key={t.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{t.title || '(Untitled)'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.location || '—'}</div>
                    </td>
                    <td>{t.studentName}</td>
                    <td>{fmtKes(t.pricePerPerson)}<span style={{ fontSize: 11, color: 'var(--text-muted)' }}>/pax</span></td>
                    <td><span className="badge badge-blue">{t.category || '—'}</span></td>
                    <td>{fmtDate(t.submittedAt)}</td>
                    <td>
                      {t.hasDocumentary && <span title="Documentary" style={{ marginRight: 4 }}>🎬</span>}
                      {t.hasPublication && <span title="Publication">📄</span>}
                      {!t.hasDocumentary && !t.hasPublication && <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>None</span>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button className="btn btn-primary btn-sm" onClick={() => openModal(t, 'approve')}>
                          ✅ Approve
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => openModal(t, 'reject')}>
                          ❌ Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="divider-row">
        <div className="card">
          <div className="card-header">
            <span className="card-title">Tour Status Breakdown</span>
            <span className="badge badge-gray">{stats.totalTours} total</span>
          </div>
          <div className="card-body">
            <StatusBar label="Approved" count={stats.approvedTours} total={stats.totalTours} color="var(--green-light)" />
            <StatusBar label="Pending"  count={stats.pendingTours}  total={stats.totalTours} color="var(--gold)" />
            <StatusBar label="Draft"    count={stats.draftTours}    total={stats.totalTours} color="var(--text-muted)" />
            <StatusBar label="Rejected" count={stats.rejectedTours} total={stats.totalTours} color="var(--danger)" />
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <span className="card-title">User Breakdown</span>
            <span className="badge badge-gray">{stats.totalUsers} total</span>
          </div>
          <div className="card-body">
            <StatusBar label="Students"   count={stats.students}   total={stats.totalUsers} color="var(--green-light)" />
            <StatusBar label="Travelers"  count={stats.travelers}  total={stats.totalUsers} color="var(--info)" />
            <StatusBar label="Unverified" count={stats.unverified} total={stats.totalUsers} color="var(--gold)" />
          </div>
        </div>
      </div>

      {/* Activity feed */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">Recent Activity</span>
          <button className="btn btn-outline btn-sm" onClick={loadStats}>↻ Refresh</button>
        </div>
        <div className="card-body" style={{ padding: '8px 20px' }}>
          {activity.length === 0
            ? <div className="empty-state"><p>No activity yet.</p></div>
            : activity.map((a) => (
              <div className="activity-item" key={a.id + a.type}>
                <div className="activity-dot" style={{ background: ACTIVITY_COLORS[a.type] || '#999' }} />
                <div>
                  <div className="activity-text">{a.text}</div>
                  <div className="activity-time">{fmtTime(a.ts)}</div>
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Approve Modal */}
      {modal?.type === 'approve' && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">✅ Approve Tour</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Approving <strong>"{modal.tour.title}"</strong> will make it live for travelers to book.
            </p>
            <div className="form-group">
              <label className="label">Feedback for student (optional)</label>
              <textarea className="input" rows={3} value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Great work! Well-researched tour…" style={{ resize: 'vertical' }} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={closeModal}>Cancel</button>
              <button className="btn btn-primary" onClick={handleApprove} disabled={submitting}>
                {submitting ? 'Approving…' : '✅ Approve Tour'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {modal?.type === 'reject' && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">❌ Reject Tour</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Please give <strong>"{modal.tour.title}"</strong> a clear reason so the student can improve.
            </p>
            <div className="form-group">
              <label className="label">Reason for rejection <span style={{ color: 'var(--danger)' }}>*</span></label>
              <textarea className="input" rows={4} value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Please add more detail to the itinerary and revise the pricing…"
                style={{ resize: 'vertical' }} />
              {!feedback.trim() && <span className="error-text">A reason is required.</span>}
            </div>
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={closeModal}>Cancel</button>
              <button className="btn btn-danger" onClick={handleReject} disabled={submitting || !feedback.trim()}>
                {submitting ? 'Rejecting…' : '❌ Reject Tour'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, sub, color, highlight }) {
  return (
    <div className="stat-card" style={highlight ? { borderColor: 'var(--gold)', borderWidth: 2 } : {}}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={color ? { color } : {}}>{value}</div>
      <div className="stat-sub">{sub}</div>
    </div>
  );
}

function StatusBar({ label, count, total, color }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{label}</span>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{count} ({pct}%)</span>
      </div>
      <div style={{ height: 6, background: 'var(--border)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4, transition: 'width .4s' }} />
      </div>
    </div>
  );
}
