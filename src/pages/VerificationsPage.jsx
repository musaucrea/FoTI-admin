/**
 * VerificationsPage — businesses (tour companies, hotels, homestays) sit in a
 * pending queue from the moment they register. An admin reviews the documents
 * they uploaded and approves or sends them back. Approving flips isVerified,
 * which is what lets their listings go live.
 *
 * Mirrors VerificationReviewScreen in the mobile app; the document specs below
 * are kept in step with TOUR_COMPANY_VERIFICATION / HOTEL_VERIFICATION in the
 * app's src/utils/constants.js.
 */
import React, { useEffect, useState } from 'react';
import {
  collection, getDocs, query, where, doc, serverTimestamp, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';

const TOUR_COMPANY_VERIFICATION = [
  { key: 'businessRegNo',   label: 'Business registration number', type: 'text' },
  { key: 'businessRegDoc',  label: 'Business registration certificate', type: 'file' },
  { key: 'kraPin',          label: 'KRA PIN', type: 'text' },
  { key: 'traLicenceNo',    label: 'Tourism Regulatory Authority licence no.', type: 'text' },
  { key: 'traLicenceDoc',   label: 'TRA operator licence', type: 'file' },
  { key: 'ownerIdDoc',      label: "Owner's national ID or passport", type: 'file' },
  { key: 'insuranceDoc',    label: 'Public liability insurance', type: 'file' },
  { key: 'payoutAccount',   label: 'M-Pesa / bank payout account', type: 'text' },
];

const HOTEL_VERIFICATION = [
  { key: 'businessRegNo',   label: 'Business registration number', type: 'text' },
  { key: 'businessRegDoc',  label: 'Business registration certificate', type: 'file' },
  { key: 'kraPin',          label: 'KRA PIN', type: 'text' },
  { key: 'traRegNo',        label: 'Tourism Regulatory Authority registration no.', type: 'text' },
  { key: 'traClassDoc',     label: 'TRA accommodation registration / classification certificate', type: 'file' },
  { key: 'countyPermitDoc', label: 'County single-business permit', type: 'file' },
  { key: 'ownershipDoc',    label: 'Proof of ownership or authorisation to list', type: 'file' },
  { key: 'ownerIdDoc',      label: 'Owner / manager national ID or passport', type: 'file' },
  { key: 'payoutAccount',   label: 'M-Pesa / bank payout account', type: 'text' },
];

// Student guides are people, not businesses: they are vetted on their enrolment
// by their FoTI lecturer, not on trade licences. A student cannot obtain a TRA
// operator licence, business registration or public liability cover, so reviewing
// them against the tour-company spec left them permanently unverifiable.
// Both required fields are captured at registration, and the documents are
// optional on purpose — students have no upload screen in the app.
const STUDENT_VERIFICATION = [
  { key: 'university',    label: 'University / institution', type: 'text', required: true },
  { key: 'studentId',     label: 'Student number', type: 'text', required: true },
  { key: 'studentIdDoc',  label: 'Student ID or enrolment letter', type: 'file' },
  { key: 'nationalIdDoc', label: 'National ID or passport', type: 'file' },
  { key: 'payoutAccount', label: 'M-Pesa payout account', type: 'text' },
];

const specFor = (role) => {
  if (role === 'hotel') return HOTEL_VERIFICATION;
  if (role === 'student') return STUDENT_VERIFICATION;
  return TOUR_COMPANY_VERIFICATION;
};

// A student's enrolment details live on the profile itself, not in the
// verification map that an uploader would fill in.
const valueFor = (item, key) => (item.verification || {})[key] ?? item[key] ?? null;

const ROLE_LABEL = {
  hotel:        { text: 'Hotel / Homestay', cls: 'badge-blue' },
  tour_company: { text: 'Tour Company',     cls: 'badge-gold' },
  student:      { text: 'Student Guide',    cls: 'badge-green' },
};

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function VerificationsPage() {
  const [items, setItems]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [acting, setActing]     = useState(null);
  const [modal, setModal]       = useState(null);   // 'reject'
  const [selected, setSelected] = useState(null);
  const [note, setNote]         = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      // Documents are no longer kept on the public profile — the app moved them
      // into the private supplier_verifications collection. Reading only the
      // user document showed every submitted file as "not provided".
      const [snap, verificationSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('verificationStatus', '==', 'pending'))),
        getDocs(collection(db, 'supplier_verifications')),
      ]);
      const privateByUid = new Map(verificationSnap.docs.map(d => [d.id, d.data()]));
      const data = snap.docs
        .map(d => ({ uid: d.id, ...d.data() }))
        .map(u => ({ ...u, verification: privateByUid.get(u.uid) || u.verification || {} }))
        .sort((a, b) =>
          (b.verification?.submittedAt?.seconds || 0) - (a.verification?.submittedAt?.seconds || 0));
      setItems(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const review = async (uid, approve, reviewNote = '') => {
    setActing(uid);
    try {
      const status = approve ? 'verified' : 'rejected';
      // Both records move together: the profile drives badges and access, the
      // private document drives the app's review queue. Updating only the
      // profile left the account sitting in the mobile queue after a decision.
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        verificationStatus: status,
        isVerified: !!approve,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'supplier_verifications', uid), {
        status,
        reviewNote,
        reviewedAt: serverTimestamp(),
      }, { merge: true });
      await batch.commit();
      setItems(prev => prev.filter(i => i.uid !== uid));
      closeModal();
    } catch (err) {
      console.error(err);
    } finally {
      setActing(null);
    }
  };

  const closeModal = () => { setModal(null); setSelected(null); setNote(''); };

  const submittedCount = items.filter(i => i.verification?.submittedAt).length;

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <span className="card-title">
            Businesses awaiting verification
            {items.length > 0 && ` (${items.length})`}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {submittedCount} with documents submitted
            </span>
            <button className="btn btn-outline btn-sm" onClick={load}>↻</button>
          </div>
        </div>

        {loading ? (
          <div className="loading-wrap"><div className="spinner" /></div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">✅</div>
            <div className="empty-state-text">No businesses waiting for review</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 16 }}>
            {items.map(item => {
              const v = item.verification || {};
              const spec = specFor(item.role);
              const role = ROLE_LABEL[item.role] || { text: item.role || '—', cls: 'badge-gray' };
              const isStudent = item.role === 'student';
              // Businesses are approved on documents they submitted. Students have
              // no upload step — they are vetted by their lecturer — so waiting on
              // a submission would keep them pending forever.
              const missing = spec.filter(f => f.required && !valueFor(item, f.key));
              const awaitingDocs = isStudent ? missing.length > 0 : !v.submittedAt;
              const busy = acting === item.uid;

              return (
                <div
                  key={item.uid}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 16,
                    background: 'var(--surface, #fff)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>
                        {item.companyName || item.fullName || 'Business'}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                        {item.email}{item.phone ? ` · ${item.phone}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                      <span className={`badge ${role.cls}`}>{role.text}</span>
                      <span className="badge badge-gold">
                        {isStudent
                          ? (awaitingDocs ? 'Enrolment details missing' : 'Ready to review')
                          : awaitingDocs ? 'Awaiting docs' : `Submitted ${fmtDate(v.submittedAt)}`}
                      </span>
                    </div>
                  </div>

                  <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />

                  {isStudent ? (
                    <>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10 }}>
                        Student guide — verified on enrolment once their lecturer confirms
                        them. No trade licences apply.
                      </div>
                      <div className="table-wrap">
                        <table>
                          <tbody>
                            {spec.map(f => {
                              const val = valueFor(item, f.key);
                              return (
                                <tr key={f.key}>
                                  <td style={{ color: 'var(--text-muted)', fontSize: 12, width: '55%' }}>
                                    {f.label}{f.required ? ' *' : ''}
                                  </td>
                                  <td>
                                    {!val ? (
                                      <span style={{ color: 'var(--text-muted)' }}>— not provided</span>
                                    ) : f.type === 'file' ? (
                                      <a href={val} target="_blank" rel="noopener noreferrer"
                                         style={{ fontWeight: 600 }}>
                                        View document ↗
                                      </a>
                                    ) : (
                                      <span style={{ fontWeight: 600 }}>{val}</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : awaitingDocs ? (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      Registered, but hasn't uploaded documents yet — nothing to review.
                      They stay pending and cannot publish listings until verified.
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <tbody>
                          {spec.map(f => {
                            const val = v[f.key];
                            return (
                              <tr key={f.key}>
                                <td style={{ color: 'var(--text-muted)', fontSize: 12, width: '55%' }}>
                                  {f.label}
                                </td>
                                <td>
                                  {!val ? (
                                    <span style={{ color: 'var(--text-muted)' }}>— not provided</span>
                                  ) : f.type === 'file' ? (
                                    <a href={val} target="_blank" rel="noopener noreferrer"
                                       style={{ fontWeight: 600 }}>
                                      View document ↗
                                    </a>
                                  ) : (
                                    <span style={{ fontWeight: 600 }}>{val}</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                    <button
                      className="btn btn-outline btn-sm"
                      disabled={busy}
                      onClick={() => { setSelected(item); setModal('reject'); }}
                    >
                      Send back
                    </button>
                    {/* Nothing submitted means nothing to review, so approving is
                        blocked. Say that on the button itself — a green "Verify
                        business" reads as clickable and leaves the admin tapping
                        a dead control. */}
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={busy || awaitingDocs}
                      title={awaitingDocs
                        ? (isStudent
                          ? 'Their enrolment details are incomplete'
                          : 'They have not submitted documents yet')
                        : ''}
                      onClick={() => review(item.uid, true)}
                    >
                      {busy
                        ? 'Saving…'
                        : awaitingDocs
                          ? (isStudent ? 'Enrolment incomplete' : 'Awaiting documents')
                          : isStudent ? '✅ Verify student' : '✅ Verify business'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Send-back modal — a reason is required so the business knows what to fix */}
      {modal === 'reject' && selected && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-title">Send back for changes</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              <strong>{selected.companyName || selected.fullName}</strong> will be marked rejected
              and can resubmit. Tell them what needs fixing.
            </p>
            <div className="form-group">
              <label className="label">
                Reason <span style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <textarea
                className="input"
                rows={4}
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="The TRA licence has expired — please upload a current one."
                style={{ resize: 'vertical' }}
              />
              {!note.trim() && <span className="error-text">A reason is required.</span>}
            </div>
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={closeModal}>Cancel</button>
              <button
                className="btn btn-danger"
                disabled={!note.trim() || acting === selected.uid}
                onClick={() => review(selected.uid, false, note.trim())}
              >
                {acting === selected.uid ? 'Saving…' : 'Send back'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
