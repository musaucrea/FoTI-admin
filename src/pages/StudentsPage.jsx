import React, { useEffect, useState } from 'react';
import {
  collection, getDocs, query, where, doc, updateDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};

const TABS = [
  { id: 'unverified', label: '⏳ Pending', roleFilter: null, verifiedFilter: false },
  { id: 'verified',   label: '✅ Verified', roleFilter: null, verifiedFilter: true },
  { id: 'students',   label: '🎓 Students', roleFilter: 'student', verifiedFilter: null },
  { id: 'companies',  label: '🏢 Tour Companies', roleFilter: 'tour_company', verifiedFilter: null },
  { id: 'all',        label: '👥 All', roleFilter: null, verifiedFilter: null },
];

export default function StudentsPage() {
  const [activeTab, setActiveTab] = useState('unverified');
  const [records, setRecords]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [actionId, setActionId]   = useState(null);
  const [search, setSearch]       = useState('');

  useEffect(() => { load(); }, [activeTab]);

  const load = async () => {
    setLoading(true);
    try {
      const tabConf = TABS.find(t => t.id === activeTab);
      let q;

      if (activeTab === 'unverified') {
        // Pending: both students AND tour companies that are unverified
        // Firestore doesn't support OR queries on different fields, so fetch both
        const [studSnap, compSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('isVerified', '==', false))),
          getDocs(query(collection(db, 'users'), where('role', '==', 'tour_company'), where('isVerified', '==', false))),
        ]);
        const combined = [
          ...studSnap.docs.map(d => ({ id: d.id, ...d.data() })),
          ...compSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        ].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setRecords(combined);
        setLoading(false);
        return;
      }

      if (tabConf?.roleFilter) {
        q = query(collection(db, 'users'), where('role', '==', tabConf.roleFilter));
      } else if (activeTab === 'verified') {
        // Verified students + companies
        const [studSnap, compSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), where('role', '==', 'student'), where('isVerified', '==', true))),
          getDocs(query(collection(db, 'users'), where('role', '==', 'tour_company'), where('isVerified', '==', true))),
        ]);
        const combined = [
          ...studSnap.docs.map(d => ({ id: d.id, ...d.data() })),
          ...compSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        ].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setRecords(combined);
        setLoading(false);
        return;
      } else {
        // All: students + tour companies
        const [studSnap, compSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), where('role', '==', 'student'))),
          getDocs(query(collection(db, 'users'), where('role', '==', 'tour_company'))),
        ]);
        const combined = [
          ...studSnap.docs.map(d => ({ id: d.id, ...d.data() })),
          ...compSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        ].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setRecords(combined);
        setLoading(false);
        return;
      }

      const snap = await getDocs(q);
      setRecords(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const toggleVerify = async (record) => {
    setActionId(record.id);
    try {
      const newValue = !record.isVerified;
      // verificationStatus drives the Verifications queue. Flipping only
      // isVerified here left people verified on this page but still sitting in
      // that queue forever, with the two pages disagreeing about the same account.
      await updateDoc(doc(db, 'users', record.id), {
        isVerified: newValue,
        verificationStatus: newValue ? 'verified' : 'pending',
        updatedAt: serverTimestamp(),
      });
      setRecords(prev => prev.map(r => r.id === record.id ? { ...r, isVerified: newValue } : r));
    } catch (err) { alert(err.message); }
    finally { setActionId(null); }
  };

  const initials = (name) => (name || '?').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  const filtered = records.filter(r =>
    !search ||
    r.fullName?.toLowerCase().includes(search.toLowerCase()) ||
    r.companyName?.toLowerCase().includes(search.toLowerCase()) ||
    r.email?.toLowerCase().includes(search.toLowerCase()) ||
    r.university?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div className="tabs">
        {TABS.map(t => (
          <button key={t.id} className={`tab${activeTab === t.id ? ' active' : ''}`} onClick={() => setActiveTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">
            {TABS.find(t => t.id === activeTab)?.label.replace(/^[^ ]+ /, '')}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              className="search-input"
              placeholder="Search name, email, university…"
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
                <div className="empty-state-icon">🎓</div>
                <div className="empty-state-text">
                  {activeTab === 'unverified' ? 'No pending verifications — all caught up!' : 'No records found'}
                </div>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name / Company</th>
                      <th>Type</th>
                      <th>University / Reg No</th>
                      <th>Joined</th>
                      <th>Tours</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(r => (
                      <tr key={r.id}>
                        <td>
                          <div className="user-cell">
                            <div className="avatar">{initials(r.companyName || r.fullName)}</div>
                            <div>
                              <div style={{ fontWeight: 600 }}>{r.companyName || r.fullName || '—'}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${r.role === 'tour_company' ? 'badge-orange' : 'badge-green'}`}>
                            {r.role === 'tour_company' ? '🏢 Company' : '🎓 Student'}
                          </span>
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {r.university || r.businessRegNo || '—'}
                        </td>
                        <td>{fmtDate(r.createdAt)}</td>
                        <td>{r.totalTours || 0}</td>
                        <td>
                          <span className={`badge ${r.isVerified ? 'badge-green' : 'badge-gold'}`}>
                            {r.isVerified ? '✓ Verified' : '⏳ Pending'}
                          </span>
                        </td>
                        <td>
                          <button
                            className={`btn btn-sm ${r.isVerified ? 'btn-outline' : 'btn-primary'}`}
                            onClick={() => toggleVerify(r)}
                            disabled={actionId === r.id}
                          >
                            {actionId === r.id ? '…' : r.isVerified ? 'Unverify' : '✓ Verify'}
                          </button>
                        </td>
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
