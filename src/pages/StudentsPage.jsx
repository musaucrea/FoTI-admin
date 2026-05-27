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

export default function StudentsPage() {
  const [tab, setTab]         = useState('unverified');
  const [students, setStudents] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [actionId, setActionId] = useState(null);
  const [search, setSearch]     = useState('');

  useEffect(() => { load(); }, [tab]);

  const load = async () => {
    setLoading(true);
    try {
      const q = tab === 'all'
        ? query(collection(db, 'users'), where('role', '==', 'student'))
        : query(collection(db, 'users'), where('role', '==', 'student'), where('isVerified', '==', tab === 'verified'));
      const snap = await getDocs(q);
      setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const toggleVerify = async (student) => {
    setActionId(student.id);
    try {
      const newValue = !student.isVerified;
      await updateDoc(doc(db, 'users', student.id), {
        isVerified: newValue,
        updatedAt: serverTimestamp(),
      });
      setStudents(prev => prev.map(s =>
        s.id === student.id ? { ...s, isVerified: newValue } : s,
      ));
    } catch (err) { console.error(err); }
    finally { setActionId(null); }
  };

  const filtered = students.filter(s =>
    !search ||
    s.fullName?.toLowerCase().includes(search.toLowerCase()) ||
    s.email?.toLowerCase().includes(search.toLowerCase()) ||
    s.university?.toLowerCase().includes(search.toLowerCase()),
  );

  const initials = (name) => (name || '?').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div>
      <div className="tabs">
        {[
          { id: 'unverified', label: '⏳ Pending Verification' },
          { id: 'verified',   label: '✅ Verified' },
          { id: 'all',        label: '👥 All Students' },
        ].map(t => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">
            {tab === 'unverified' ? 'Students Pending Verification' : tab === 'verified' ? 'Verified Students' : 'All Students'}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              className="search-input"
              placeholder="Search students…"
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
                <div className="empty-state-text">No {tab === 'all' ? '' : tab} students found</div>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>University</th>
                      <th>Joined</th>
                      <th>Tours</th>
                      <th>Bookings</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(s => (
                      <tr key={s.id}>
                        <td>
                          <div className="user-cell">
                            <div className="avatar">{initials(s.fullName)}</div>
                            <div>
                              <div style={{ fontWeight: 600 }}>{s.fullName || '—'}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>{s.university || '—'}</td>
                        <td>{fmtDate(s.createdAt)}</td>
                        <td>{s.totalTours || 0}</td>
                        <td>{s.totalBookings || 0}</td>
                        <td>
                          <span className={`badge ${s.isVerified ? 'badge-green' : 'badge-gold'}`}>
                            {s.isVerified ? '✓ Verified' : '⏳ Pending'}
                          </span>
                        </td>
                        <td>
                          <button
                            className={`btn btn-sm ${s.isVerified ? 'btn-outline' : 'btn-primary'}`}
                            onClick={() => toggleVerify(s)}
                            disabled={actionId === s.id}
                          >
                            {actionId === s.id ? '…' : s.isVerified ? 'Unverify' : '✓ Verify'}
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
