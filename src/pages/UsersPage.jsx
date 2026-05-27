import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';

const ROLE_BADGE = {
  student:  'badge-green',
  traveler: 'badge-blue',
  lecturer: 'badge-gold',
  admin:    'badge-red',
};

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

export default function UsersPage() {
  const [users, setUsers]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState('all');
  const [search, setSearch]   = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const initials = (name) => (name || '?').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  const filtered = users.filter(u => {
    const matchRole = filter === 'all' || u.role === filter;
    const matchSearch = !search ||
      u.fullName?.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      u.university?.toLowerCase().includes(search.toLowerCase());
    return matchRole && matchSearch;
  });

  const counts = {
    all:      users.length,
    student:  users.filter(u => u.role === 'student').length,
    traveler: users.filter(u => u.role === 'traveler').length,
    lecturer: users.filter(u => u.role === 'lecturer').length,
    admin:    users.filter(u => u.role === 'admin').length,
  };

  return (
    <div>
      <div className="tabs">
        {['all','student','traveler','lecturer','admin'].map(r => (
          <button key={r} className={`tab${filter === r ? ' active' : ''}`} onClick={() => setFilter(r)}>
            {r.charAt(0).toUpperCase() + r.slice(1)}s ({counts[r]})
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Platform Users</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              className="search-input"
              placeholder="Search users…"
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
                <div className="empty-state-icon">👥</div>
                <div className="empty-state-text">No users found</div>
              </div>
            )
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>University / Info</th>
                      <th>Joined</th>
                      <th>Tours</th>
                      <th>Bookings</th>
                      <th>Earnings</th>
                      <th>Verified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(u => (
                      <tr key={u.id}>
                        <td>
                          <div className="user-cell">
                            <div className="avatar">{initials(u.fullName)}</div>
                            <div>
                              <div style={{ fontWeight: 600 }}>{u.fullName || '—'}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td><span className={`badge ${ROLE_BADGE[u.role] || 'badge-gray'}`}>{u.role}</span></td>
                        <td>{u.university || u.bio || '—'}</td>
                        <td>{fmtDate(u.createdAt)}</td>
                        <td>{u.totalTours    || 0}</td>
                        <td>{u.totalBookings || 0}</td>
                        <td>{u.totalEarnings ? fmtKes(u.totalEarnings) : '—'}</td>
                        <td>
                          {u.role === 'student'
                            ? <span className={`badge ${u.isVerified ? 'badge-green' : 'badge-gold'}`}>
                                {u.isVerified ? '✓' : '⏳'}
                              </span>
                            : <span style={{ color: 'var(--text-muted)' }}>—</span>
                          }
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
