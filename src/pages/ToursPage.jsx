import React, { useEffect, useState } from 'react';
import {
  collection, getDocs, query, where, doc, updateDoc, serverTimestamp, getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';

const STATUS_BADGE = {
  pending:  'badge-gold',
  approved: 'badge-green',
  rejected: 'badge-red',
  draft:    'badge-gray',
  completed:'badge-blue',
};

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

export default function ToursPage() {
  const [tab, setTab]       = useState('pending');
  const [tours, setTours]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null); // tour being actioned
  const [modal, setModal]   = useState(null);     // 'approve' | 'reject'
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => { loadTours(); }, [tab]);

  const loadTours = async () => {
    setLoading(true);
    try {
      // Avoid orderBy+where compound queries that need composite Firestore indexes.
      // Filter by status client-side and sort after fetching.
      const q = tab === 'all'
        ? query(collection(db, 'tours'))
        : query(collection(db, 'tours'), where('status', '==', tab));

      const snap = await getDocs(q);
      let data = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      // Sort client-side
      data = data.sort((a, b) => {
        const aTs = (tab === 'pending' ? a.submittedAt : a.updatedAt || a.createdAt)?.seconds ?? 0;
        const bTs = (tab === 'pending' ? b.submittedAt : b.updatedAt || b.createdAt)?.seconds ?? 0;
        return tab === 'pending' ? aTs - bTs : bTs - aTs;
      });

      // Enrich with student name
      const enriched = await Promise.all(data.map(async (t) => {
        if (!t.studentId) return { ...t, studentName: 'Unknown' };
        try {
          const u = await getDoc(doc(db, 'users', t.studentId));
          return { ...t, studentName: u.data()?.fullName || 'Unknown' };
        } catch { return { ...t, studentName: 'Unknown' }; }
      }));

      setTours(enriched);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openModal = (tour, type) => { setSelected(tour); setModal(type); setFeedback(''); };
  const closeModal = () => { setSelected(null); setModal(null); setFeedback(''); };

  const handleApprove = async () => {
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'tours', selected.id), {
        status: 'approved',
        approvedBy: auth.currentUser.uid,
        approvalFeedback: feedback,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      closeModal();
      loadTours();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const handleReject = async () => {
    if (!feedback.trim()) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'tours', selected.id), {
        status: 'rejected',
        reviewedBy: auth.currentUser.uid,
        rejectionReason: feedback,
        updatedAt: serverTimestamp(),
      });
      closeModal();
      loadTours();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const filtered = tours.filter(t =>
    !search || t.title?.toLowerCase().includes(search.toLowerCase()) ||
    t.studentName?.toLowerCase().includes(search.toLowerCase()),
  );

  const TABS = [
    { id: 'pending',  label: '⏳ Pending', count: tours.length && tab === 'pending' ? tours.length : null },
    { id: 'approved', label: '✅ Approved' },
    { id: 'rejected', label: '❌ Rejected' },
    { id: 'draft',    label: '📝 Drafts' },
    { id: 'all',      label: '📋 All Tours' },
  ];

  return (
    <div>
      <div className="tabs">
        {TABS.map(t => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}{t.count ? ` (${t.count})` : ''}
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">
            {tab === 'pending' ? 'Tours Awaiting Approval' : tab.charAt(0).toUpperCase() + tab.slice(1) + ' Tours'}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              className="search-input"
              placeholder="Search tours…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <button className="btn btn-outline btn-sm" onClick={loadTours}>↻</button>
          </div>
        </div>

        {loading
          ? <div className="loading-wrap"><div className="spinner" /></div>
          : filtered.length === 0
            ? (
              <div className="empty-state">
                <div className="empty-state-icon">🗺️</div>
                <div className="empty-state-text">No {tab} tours</div>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tour</th>
                      <th>Student</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Media</th>
                      {tab === 'pending' && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(t => (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.title || '(Untitled)'}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.location || '—'}</div>
                        </td>
                        <td>{t.studentName}</td>
                        <td><span className="badge badge-blue">{t.category || '—'}</span></td>
                        <td>{fmtKes(t.pricePerPerson)}<span style={{ fontSize: 11, color: 'var(--text-muted)' }}>/pax</span></td>
                        <td><span className={`badge ${STATUS_BADGE[t.status] || 'badge-gray'}`}>{t.status}</span></td>
                        <td>{fmtDate(t.submittedAt || t.createdAt)}</td>
                        <td>
                          {t.hasDocumentary && <span title="Documentary" style={{ marginRight: 4 }}>🎬</span>}
                          {t.hasPublication && <span title="Publication">📄</span>}
                          {!t.hasDocumentary && !t.hasPublication && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                        </td>
                        {tab === 'pending' && (
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button className="btn btn-primary btn-sm" onClick={() => openModal(t, 'approve')}>Approve</button>
                              <button className="btn btn-danger btn-sm"  onClick={() => openModal(t, 'reject')}>Reject</button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        }
      </div>

      {/* Approve Modal */}
      {modal === 'approve' && selected && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">✅ Approve Tour</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Approving <strong>"{selected.title}"</strong> will make it live on the platform for travelers to book.
            </p>
            <div className="form-group">
              <label className="label">Feedback for student (optional)</label>
              <textarea
                className="input"
                rows={3}
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Great work! Well-researched tour…"
                style={{ resize: 'vertical' }}
              />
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
      {modal === 'reject' && selected && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">❌ Reject Tour</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Rejecting <strong>"{selected.title}"</strong>. Please provide a reason so the student can improve.
            </p>
            <div className="form-group">
              <label className="label">Reason for rejection <span style={{ color: 'var(--danger)' }}>*</span></label>
              <textarea
                className="input"
                rows={4}
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Please revise the pricing structure and add more detail to the itinerary…"
                style={{ resize: 'vertical' }}
              />
              {!feedback.trim() && <span className="error-text">Reason is required.</span>}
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
