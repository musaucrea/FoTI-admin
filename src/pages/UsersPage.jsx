import React, { useEffect, useState } from 'react';
import { collection, getDocs, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

const ROLE_CONFIG = {
  student:    { badge: 'badge-green',  label: 'Student' },
  traveler:   { badge: 'badge-blue',   label: 'Traveler' },
  lecturer:   { badge: 'badge-gold',   label: 'Lecturer' },
  admin:      { badge: 'badge-red',    label: 'Admin' },
  super_admin:{ badge: 'badge-purple', label: 'Super Admin' },
  tour_company:{ badge: 'badge-orange',label: 'Tour Company' },
};

const STAFF_ROLES = ['admin', 'super_admin', 'lecturer'];

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};
const fmtKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

export default function UsersPage({ profile }) {
  const [users, setUsers]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [filter, setFilter]     = useState('all');
  const [search, setSearch]     = useState('');
  const [actionId, setActionId] = useState(null);
  const [roleModal, setRoleModal] = useState(null); // { user }

  const isSuperAdmin = profile?.role === 'super_admin';

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => !u.isDeleted));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const initials = (name) => (name || '?').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  const handleVerify = async (u) => {
    if (!window.confirm(`Verify ${u.companyName || u.fullName}?`)) return;
    setActionId(u.id);
    try {
      await updateDoc(doc(db, 'users', u.id), { isVerified: true, updatedAt: serverTimestamp() });
      setUsers(prev => prev.map(x => x.id === u.id ? { ...x, isVerified: true } : x));
    } catch (err) { alert(err.message); }
    finally { setActionId(null); }
  };

  const handleChangeRole = async (u, newRole) => {
    if (!window.confirm(`Change ${u.fullName}'s role to ${ROLE_CONFIG[newRole]?.label}?`)) return;
    setRoleModal(null);
    setActionId(u.id);
    try {
      await updateDoc(doc(db, 'users', u.id), {
        role: newRole,
        isVerified: STAFF_ROLES.includes(newRole) ? true : u.isVerified,
        updatedAt: serverTimestamp(),
      });
      setUsers(prev => prev.map(x => x.id === u.id ? { ...x, role: newRole } : x));
    } catch (err) { alert(err.message); }
    finally { setActionId(null); }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Soft-delete ${u.fullName}? They will lose access but data is kept.`)) return;
    setActionId(u.id);
    try {
      await updateDoc(doc(db, 'users', u.id), {
        isDeleted: true, isActive: false,
        deletedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      setUsers(prev => prev.filter(x => x.id !== u.id));
    } catch (err) { alert(err.message); }
    finally { setActionId(null); }
  };

  const FILTER_OPTIONS = [
    { id: 'all',          label: 'All' },
    { id: 'student',      label: 'Students' },
    { id: 'traveler',     label: 'Travelers' },
    { id: 'tour_company', label: 'Companies' },
    { id: 'lecturer',     label: 'Lecturers' },
    { id: 'admin',        label: 'Admins' },
    { id: 'super_admin',  label: 'Super Admins' },
  ];

  const counts = {};
  FILTER_OPTIONS.forEach(f => {
    counts[f.id] = f.id === 'all' ? users.length : users.filter(u => u.role === f.id).length;
  });

  const filtered = users.filter(u => {
    const matchRole = filter === 'all' || u.role === filter;
    const matchSearch = !search ||
      u.fullName?.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      u.companyName?.toLowerCase().includes(search.toLowerCase()) ||
      u.university?.toLowerCase().includes(search.toLowerCase());
    return matchRole && matchSearch;
  });

  return (
    <div>
      <div className="tabs" style={{ flexWrap: 'wrap' }}>
        {FILTER_OPTIONS.map(f => (
          <button key={f.id} className={`tab${filter === f.id ? ' active' : ''}`} onClick={() => setFilter(f.id)}>
            {f.label} ({counts[f.id]})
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
            ? <div className="empty-state"><div className="empty-state-icon">👥</div><div className="empty-state-text">No users found</div></div>
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Info</th>
                      <th>Joined</th>
                      <th>Tours</th>
                      <th>Earnings</th>
                      <th>Status</th>
                      {isSuperAdmin && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(u => {
                      const rc = ROLE_CONFIG[u.role] || { badge: 'badge-gray', label: u.role };
                      const busy = actionId === u.id;
                      const needsVerify = (u.role === 'student' || u.role === 'tour_company') && !u.isVerified;
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="user-cell">
                              <div className="avatar">{initials(u.companyName || u.fullName)}</div>
                              <div>
                                <div style={{ fontWeight: 600 }}>{u.companyName || u.fullName || '—'}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td><span className={`badge ${rc.badge}`}>{rc.label}</span></td>
                          <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {u.university || u.companyName || u.bio || '—'}
                          </td>
                          <td>{fmtDate(u.createdAt)}</td>
                          <td>{u.totalTours || 0}</td>
                          <td>{u.totalEarnings ? fmtKes(u.totalEarnings) : '—'}</td>
                          <td>
                            <span className={`badge ${u.isVerified ? 'badge-green' : 'badge-gold'}`}>
                              {u.isVerified ? '✓ Verified' : '⏳ Pending'}
                            </span>
                          </td>
                          {isSuperAdmin && (
                            <td>
                              <div style={{ display: 'flex', gap: 4 }}>
                                {needsVerify && (
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => handleVerify(u)}
                                    disabled={busy}
                                  >
                                    {busy ? '…' : '✓ Verify'}
                                  </button>
                                )}
                                {u.id !== profile?.uid && (
                                  <>
                                    <button
                                      className="btn btn-outline btn-sm"
                                      onClick={() => setRoleModal(u)}
                                      disabled={busy}
                                      title="Change role"
                                    >
                                      ⇅ Role
                                    </button>
                                    <button
                                      className="btn btn-sm"
                                      style={{ background: 'var(--danger-pale)', color: 'var(--danger)', border: '1px solid var(--danger-pale)' }}
                                      onClick={() => handleDelete(u)}
                                      disabled={busy}
                                      title="Delete user"
                                    >
                                      🗑
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
        }
      </div>

      {/* Change Role Modal */}
      {roleModal && (
        <div className="modal-backdrop" onClick={() => setRoleModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <div className="modal-title">⇅ Change Role</div>
            <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              Select a new role for <strong>{roleModal.fullName}</strong>:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {Object.entries(ROLE_CONFIG).map(([roleId, rc]) => (
                <button
                  key={roleId}
                  className={`btn ${roleModal.role === roleId ? 'btn-primary' : 'btn-outline'}`}
                  style={{ justifyContent: 'flex-start', gap: 10 }}
                  onClick={() => roleModal.role !== roleId && handleChangeRole(roleModal, roleId)}
                  disabled={roleModal.role === roleId}
                >
                  <span className={`badge ${rc.badge}`} style={{ fontSize: 11 }}>{rc.label}</span>
                  {roleModal.role === roleId && <span style={{ marginLeft: 'auto', fontSize: 12 }}>current</span>}
                </button>
              ))}
            </div>
            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button className="btn btn-outline" onClick={() => setRoleModal(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
