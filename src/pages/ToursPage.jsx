import React, { useEffect, useState } from 'react';
import {
  collection, getDocs, query, where, doc, updateDoc, deleteDoc, serverTimestamp, getDoc, writeBatch,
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

// Mirrors TOUR_CATEGORIES / TOUR_DURATIONS in the mobile app (src/utils/constants.js)
const CATEGORIES = [
  { id: 'coastal',   label: 'Coastal & Marine' },
  { id: 'wildlife',  label: 'Wildlife & Safari' },
  { id: 'eco',       label: 'Eco & Nature' },
  { id: 'cultural',  label: 'Cultural & Community' },
  { id: 'heritage',  label: 'Heritage & History' },
  { id: 'adventure', label: 'Adventure & Hiking' },
  { id: 'culinary',  label: 'Food & Markets' },
  { id: 'urban',     label: 'City Exploration' },
];

const DURATIONS = [
  { id: 'half_day',  label: 'Half Day (< 4hrs)' },
  { id: 'full_day',  label: 'Full Day (4–8hrs)' },
  { id: 'multi_day', label: 'Multi-Day' },
];

// Stays: hotels, homestays and lodges sell by the night rather than by the head.
// Mirrors STAY_TYPES in the mobile app.
const STAY_TYPES = [
  { id: 'homestay',   label: 'Homestay' },
  { id: 'hotel',      label: 'Hotel' },
  { id: 'lodge',      label: 'Lodge' },
  { id: 'guesthouse', label: 'Guest house' },
  { id: 'apartment',  label: 'Apartment' },
  { id: 'camp',       label: 'Camp' },
];

// What FoTI takes per provider type (COMMISSION_RATES in the mobile app)
const COMMISSION_RATES = { tour_company: 0.10, hotel: 0.10, student: 0.05 };

const isStay = (t) => t.listingType === 'stay';
const priceUnit = (t) => (t.priceUnit === 'night' || isStay(t) ? '/night' : '/pax');
const labelOf = (list, id) => list.find((x) => x.id === id)?.label || id || '—';

// Timestamp | ISO string → 'YYYY-MM-DD' for <input type="date">
const toDateInput = (v) => {
  if (!v) return '';
  if (v.seconds) return new Date(v.seconds * 1000).toISOString().slice(0, 10);
  return String(v).slice(0, 10);
};

export default function ToursPage() {
  const [tab, setTab]       = useState('pending');
  const [tours, setTours]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null); // tour being actioned
  const [modal, setModal]   = useState(null);     // 'approve' | 'reject' | 'edit' | 'delete'
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [editForm, setEditForm] = useState({});
  const [kind, setKind]     = useState('all');   // all | tour | stay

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

      // Enrich with the owning provider. Listings are now created by students,
      // tour companies and hotels alike, so prefer the provider fields the app
      // writes and fall back to the historical student ones.
      const enriched = await Promise.all(data.map(async (t) => {
        const fallback = t.providerName || t.studentName || 'Unknown';
        if (!t.studentId) return { ...t, ownerName: fallback, ownerRole: t.providerType || null };
        try {
          const u = (await getDoc(doc(db, 'users', t.studentId))).data() || {};
          return {
            ...t,
            ownerName: t.providerName || u.companyName || u.fullName || fallback,
            ownerRole: t.providerType || u.role || null,
            ownerVerified: !!u.isVerified,
          };
        } catch { return { ...t, ownerName: fallback, ownerRole: t.providerType || null }; }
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

  const openEdit = (tour) => {
    setSelected(tour);
    setEditForm({
      title: tour.title || '',
      location: tour.location || '',
      description: tour.description || '',
      researchPreview: tour.researchPreview || '',
      category: tour.category || '',
      duration: tour.duration || '',
      stayType: tour.stayType || '',
      language: tour.language || 'English',
      maxGroupSize: String(tour.maxGroupSize ?? 12),
      pricePerPerson: String(tour.pricePerPerson ?? ''),
      currency: tour.currency || 'KES',
      tourDate: toDateInput(tour.tourDate),
      paymentDeadline: toDateInput(tour.paymentDeadline),
    });
    setModal('edit');
  };

  const setF = (k, v) => setEditForm((f) => ({ ...f, [k]: v }));

  const handleSaveEdit = async () => {
    if (!editForm.title.trim() || !editForm.location.trim()) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'tours', selected.id), {
        title: editForm.title.trim(),
        location: editForm.location.trim(),
        description: editForm.description,
        researchPreview: editForm.researchPreview,
        category: editForm.category,
        duration: editForm.duration,
        // Only meaningful on stays; left untouched on tours
        ...(isStay(selected) ? { stayType: editForm.stayType } : {}),
        language: editForm.language,
        maxGroupSize: Number(editForm.maxGroupSize) || 12,
        pricePerPerson: Number(editForm.pricePerPerson) || 0,
        currency: editForm.currency,
        ...(editForm.tourDate ? { tourDate: editForm.tourDate } : {}),
        ...(editForm.paymentDeadline ? { paymentDeadline: editForm.paymentDeadline } : {}),
        updatedAt: serverTimestamp(),
      });
      closeModal();
      loadTours();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const handleDelete = async () => {
    setSubmitting(true);
    try {
      await deleteDoc(doc(db, 'tours', selected.id));
      closeModal();
      loadTours();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const handleDeleteAll = async () => {
    setSubmitting(true);
    try {
      // Wipe tours AND their bookings so no orphaned booking records remain
      const wipe = async (coll) => {
        const snap = await getDocs(collection(db, coll));
        const ids = snap.docs.map(d => d.id);
        // Firestore batches are capped at 500 writes
        for (let i = 0; i < ids.length; i += 500) {
          const batch = writeBatch(db);
          ids.slice(i, i + 500).forEach(id => batch.delete(doc(db, coll, id)));
          await batch.commit();
        }
      };
      await wipe('tours');
      await wipe('bookings');
      closeModal();
      loadTours();
    } catch (err) { console.error(err); }
    setSubmitting(false);
  };

  const filtered = tours.filter(t => {
    if (kind === 'tour' && isStay(t)) return false;
    if (kind === 'stay' && !isStay(t)) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return t.title?.toLowerCase().includes(s)
      || t.ownerName?.toLowerCase().includes(s)
      || t.location?.toLowerCase().includes(s);
  });

  const TABS = [
    { id: 'pending',  label: '⏳ Pending', count: tours.length && tab === 'pending' ? tours.length : null },
    { id: 'approved', label: '✅ Approved' },
    { id: 'rejected', label: '❌ Rejected' },
    { id: 'draft',    label: '📝 Drafts' },
    { id: 'all',      label: '📋 All Listings' },
  ];

  // Tours and stays share the collection and the approval pipeline, so this
  // narrows the same list rather than querying separately.
  const KINDS = [
    { id: 'all',  label: 'All' },
    { id: 'tour', label: '🗺️ Tours' },
    { id: 'stay', label: '🏨 Stays' },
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
            {tab === 'pending' ? 'Listings Awaiting Approval' : tab.charAt(0).toUpperCase() + tab.slice(1) + ' Listings'}
            {` (${filtered.length})`}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 4 }}>
              {KINDS.map(k => (
                <button
                  key={k.id}
                  className={`btn btn-sm ${kind === k.id ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setKind(k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <input
              className="search-input"
              placeholder="Search listings…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <button className="btn btn-outline btn-sm" onClick={loadTours}>↻</button>
            <button
              className="btn btn-outline btn-sm"
              style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }}
              onClick={() => setModal('deleteAll')}
            >
              🗑 Delete All
            </button>
          </div>
        </div>

        {loading
          ? <div className="loading-wrap"><div className="spinner" /></div>
          : filtered.length === 0
            ? (
              <div className="empty-state">
                <div className="empty-state-icon">{kind === 'stay' ? '🏨' : '🗺️'}</div>
                <div className="empty-state-text">
                  No {tab === 'all' ? '' : `${tab} `}
                  {kind === 'stay' ? 'stays' : kind === 'tour' ? 'tours' : 'listings'}
                </div>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Listing</th>
                      <th>Type</th>
                      <th>Provider</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Fee</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Media</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(t => (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{t.title || '(Untitled)'}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.location || '—'}</div>
                        </td>
                        <td>
                          <span className={`badge ${isStay(t) ? 'badge-blue' : 'badge-green'}`}>
                            {isStay(t) ? '🏨 Stay' : '🗺️ Tour'}
                          </span>
                        </td>
                        <td>
                          <div>{t.ownerName || '—'}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {t.ownerRole ? t.ownerRole.replace('_', ' ') : '—'}
                            {t.ownerVerified === false && ' · unverified'}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-gray">
                            {isStay(t) ? labelOf(STAY_TYPES, t.stayType) : (t.category || '—')}
                          </span>
                        </td>
                        <td>
                          {fmtKes(t.pricePerPerson)}
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{priceUnit(t)}</span>
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {COMMISSION_RATES[t.ownerRole] != null
                            ? `${Math.round(COMMISSION_RATES[t.ownerRole] * 100)}%`
                            : '—'}
                        </td>
                        <td><span className={`badge ${STATUS_BADGE[t.status] || 'badge-gray'}`}>{t.status}</span></td>
                        <td>{fmtDate(t.submittedAt || t.createdAt)}</td>
                        <td>
                          {t.hasDocumentary && <span title="Documentary" style={{ marginRight: 4 }}>🎬</span>}
                          {t.hasPublication && <span title="Publication">📄</span>}
                          {!t.hasDocumentary && !t.hasPublication && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {t.status === 'pending' && (
                              <>
                                <button className="btn btn-primary btn-sm" onClick={() => openModal(t, 'approve')}>Approve</button>
                                <button className="btn btn-danger btn-sm"  onClick={() => openModal(t, 'reject')}>Reject</button>
                              </>
                            )}
                            <button className="btn btn-outline btn-sm" onClick={() => openEdit(t)}>✏️ Edit</button>
                            <button className="btn btn-outline btn-sm" title="Delete tour" style={{ color: 'var(--danger)' }} onClick={() => openModal(t, 'delete')}>🗑</button>
                          </div>
                        </td>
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

      {/* Edit Modal */}
      {modal === 'edit' && selected && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ width: 600, maxWidth: '92vw', maxHeight: '86vh', overflowY: 'auto' }}>
            <div className="modal-title">✏️ Edit {isStay(selected) ? 'Stay' : 'Tour'}</div>

            <div className="form-group">
              <label className="label">Title *</label>
              <input className="input" value={editForm.title} onChange={e => setF('title', e.target.value)} />
              {!editForm.title.trim() && <span className="error-text">Title is required.</span>}
            </div>

            <div className="form-group">
              <label className="label">Location *</label>
              <input className="input" value={editForm.location} onChange={e => setF('location', e.target.value)} />
              {!editForm.location.trim() && <span className="error-text">Location is required.</span>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {isStay(selected) ? (
                <div className="form-group">
                  <label className="label">Kind of place</label>
                  <select className="input" value={editForm.stayType} onChange={e => setF('stayType', e.target.value)}>
                    <option value="">— Select —</option>
                    {STAY_TYPES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              ) : (
                <div className="form-group">
                  <label className="label">Category</label>
                  <select className="input" value={editForm.category} onChange={e => setF('category', e.target.value)}>
                    <option value="">— Select —</option>
                    {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
              )}
              {!isStay(selected) && (
                <div className="form-group">
                  <label className="label">Duration</label>
                  <select className="input" value={editForm.duration} onChange={e => setF('duration', e.target.value)}>
                    <option value="">— Select —</option>
                    {DURATIONS.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </div>
              )}
              <div className="form-group">
                <label className="label">{isStay(selected) ? 'Price per night' : 'Price per person'}</label>
                <input className="input" type="number" min="0" value={editForm.pricePerPerson} onChange={e => setF('pricePerPerson', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">Currency</label>
                <select className="input" value={editForm.currency} onChange={e => setF('currency', e.target.value)}>
                  {['KES', 'USD', 'EUR', 'GBP'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">{isStay(selected) ? 'Max guests' : 'Max group size'}</label>
                <input className="input" type="number" min="1" value={editForm.maxGroupSize} onChange={e => setF('maxGroupSize', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">Language</label>
                <input className="input" value={editForm.language} onChange={e => setF('language', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">{isStay(selected) ? 'Available from' : 'Tour date'}</label>
                <input className="input" type="date" value={editForm.tourDate} onChange={e => setF('tourDate', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">Payment deadline</label>
                <input className="input" type="date" value={editForm.paymentDeadline} onChange={e => setF('paymentDeadline', e.target.value)} />
              </div>
            </div>

            <div className="form-group">
              <label className="label">Description</label>
              <textarea className="input" rows={4} value={editForm.description} onChange={e => setF('description', e.target.value)} style={{ resize: 'vertical' }} />
            </div>

            <div className="form-group">
              <label className="label">Research preview (max 280 chars)</label>
              <textarea className="input" rows={2} maxLength={280} value={editForm.researchPreview} onChange={e => setF('researchPreview', e.target.value)} style={{ resize: 'vertical' }} />
            </div>

            <div className="modal-actions">
              <button className="btn btn-outline" onClick={closeModal}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={handleSaveEdit}
                disabled={submitting || !editForm.title.trim() || !editForm.location.trim()}
              >
                {submitting ? 'Saving…' : '💾 Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Modal */}
      {modal === 'deleteAll' && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">🗑 Delete ALL Tours</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Permanently delete <strong>every tour in the system</strong> — all statuses,
              including approved and pending ones — <strong>and all bookings</strong>.
              This cannot be undone.
            </p>
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={closeModal}>Cancel</button>
              <button className="btn btn-danger" onClick={handleDeleteAll} disabled={submitting}>
                {submitting ? 'Deleting…' : '🗑 Delete Everything'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {modal === 'delete' && selected && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">🗑 Delete Tour</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Permanently delete <strong>"{selected.title}"</strong>? This cannot be undone.
            </p>
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={closeModal}>Cancel</button>
              <button className="btn btn-danger" onClick={handleDelete} disabled={submitting}>
                {submitting ? 'Deleting…' : '🗑 Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
