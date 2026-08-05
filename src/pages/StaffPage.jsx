import React, { useEffect, useState } from 'react';
import {
  collection, getDocs, doc, setDoc, deleteDoc, updateDoc,
  query, where, serverTimestamp, orderBy,
} from 'firebase/firestore';
import { db } from '../firebase';

const ROLES = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    color: '#9D174D',
    bg: '#FCE7F3',
    limits: ['Full platform access', 'Add and remove staff', 'Approve / reject tours', 'Manage all bookings', 'Delete any user or tour'],
  },
  {
    id: 'admin',
    label: 'Admin',
    color: '#4C1D95',
    bg: '#EDE9FE',
    limits: ['Approve / reject tours', 'Manage bookings and payments', 'Verify student and company accounts', 'View all users', 'Cannot add or remove staff'],
  },
  {
    id: 'lecturer',
    label: 'Lecturer',
    color: '#92400E',
    bg: '#FEF3C7',
    limits: ['Approve / reject tour submissions', 'View and verify their own students', 'Cannot see bookings or payments', 'Cannot manage other users'],
  },
];

const fmtDate = (ts) => {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts.seconds * 1000);
  return d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function StaffPage({ profile }) {
  const [email, setEmail]         = useState('');
  const [selectedRole, setRole]   = useState(null);
  const [sending, setSending]     = useState(false);
  const [invites, setInvites]     = useState([]);
  const [staff, setStaff]         = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(true);
  const [loadingStaff, setLoadingStaff]     = useState(true);
  const [activeTab, setActiveTab] = useState('invite');

  useEffect(() => { loadInvites(); loadStaff(); }, []);

  const loadInvites = async () => {
    setLoadingInvites(true);
    try {
      const snap = await getDocs(query(collection(db, 'staff_invites'), orderBy('createdAt', 'desc')));
      setInvites(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (_) { setInvites([]); }
    finally { setLoadingInvites(false); }
  };

  const loadStaff = async () => {
    setLoadingStaff(true);
    try {
      const [adminSnap, superSnap, lecturerSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('role', '==', 'admin'))),
        getDocs(query(collection(db, 'users'), where('role', '==', 'super_admin'))),
        getDocs(query(collection(db, 'users'), where('role', '==', 'lecturer'))),
      ]);
      const combined = [
        ...adminSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        ...superSnap.docs.map(d => ({ id: d.id, ...d.data() })),
        ...lecturerSnap.docs.map(d => ({ id: d.id, ...d.data() })),
      ].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setStaff(combined);
    } catch (err) { console.error(err); }
    finally { setLoadingStaff(false); }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) { alert('Enter a valid email address.'); return; }
    if (!selectedRole) { alert('Select a role.'); return; }
    setSending(true);
    try {
      // Check for existing pending invite
      const existing = await getDocs(query(
        collection(db, 'staff_invites'),
        where('email', '==', email.toLowerCase()),
        where('status', '==', 'pending'),
      ));
      if (!existing.empty) { alert('A pending invite for this email already exists.'); return; }

      const ref = doc(collection(db, 'staff_invites'));
      await setDoc(ref, {
        id: ref.id,
        email: email.toLowerCase(),
        role: selectedRole,
        invitedByUid: profile.uid,
        invitedByName: profile.fullName,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setEmail('');
      setRole(null);
      loadInvites();
    } catch (err) { alert(err.message); }
    finally { setSending(false); }
  };

  const revokeInvite = async (invite) => {
    if (!window.confirm(`Revoke invite for ${invite.email}?`)) return;
    try {
      await deleteDoc(doc(db, 'staff_invites', invite.id));
      setInvites(prev => prev.filter(i => i.id !== invite.id));
    } catch (err) { alert(err.message); }
  };

  const changeRole = async (staffMember, newRole) => {
    if (staffMember.id === profile.uid) { alert("You can't change your own role."); return; }
    if (!window.confirm(`Change ${staffMember.fullName}'s role to ${ROLES.find(r => r.id === newRole)?.label}?`)) return;
    try {
      await updateDoc(doc(db, 'users', staffMember.id), {
        role: newRole, updatedAt: serverTimestamp(),
      });
      setStaff(prev => prev.map(s => s.id === staffMember.id ? { ...s, role: newRole } : s));
    } catch (err) { alert(err.message); }
  };

  const removeStaff = async (staffMember) => {
    if (staffMember.id === profile.uid) { alert("You can't remove yourself."); return; }
    const newRole = window.prompt(`Demote ${staffMember.fullName} to which role?\nType: traveler, student`);
    if (!newRole || !['traveler', 'student'].includes(newRole.trim().toLowerCase())) return;
    try {
      await updateDoc(doc(db, 'users', staffMember.id), {
        role: newRole.trim().toLowerCase(), updatedAt: serverTimestamp(),
      });
      setStaff(prev => prev.filter(s => s.id !== staffMember.id));
    } catch (err) { alert(err.message); }
  };

  const initials = (name) => (name || '?').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div>
      <div className="tabs">
        <button className={`tab${activeTab === 'invite' ? ' active' : ''}`} onClick={() => setActiveTab('invite')}>➕ Add Staff</button>
        <button className={`tab${activeTab === 'pending' ? ' active' : ''}`} onClick={() => setActiveTab('pending')}>
          📬 Pending Invites {invites.filter(i => i.status === 'pending').length > 0 && `(${invites.filter(i => i.status === 'pending').length})`}
        </button>
        <button className={`tab${activeTab === 'team' ? ' active' : ''}`} onClick={() => setActiveTab('team')}>
          👥 Current Staff ({staff.length})
        </button>
      </div>

      {/* ── Add Staff ── */}
      {activeTab === 'invite' && (
        <div>
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-header" style={{ background: '#F0FDF4' }}>
              <span className="card-title">ℹ️ How invites work</span>
            </div>
            <div style={{ padding: '14px 20px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
              Enter the staff member's email and select their role. When they register on the FoTI app with that exact email, they automatically receive the assigned role — no extra steps needed.
            </div>
          </div>

          <form onSubmit={handleCreateInvite}>
            <div className="card" style={{ marginBottom: 20 }}>
              <div style={{ padding: 20 }}>
                <div className="form-group">
                  <label className="label">Staff email address</label>
                  <input
                    className="input"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="lecturer@university.ac.ke"
                    required
                  />
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 20 }}>
              {ROLES.map(r => (
                <div
                  key={r.id}
                  className="card"
                  style={{
                    cursor: 'pointer', border: `2px solid ${selectedRole === r.id ? r.color : 'var(--border)'}`,
                    background: selectedRole === r.id ? r.bg : 'var(--white)',
                    transition: 'border-color .15s, background .15s', position: 'relative',
                  }}
                  onClick={() => setRole(r.id)}
                >
                  <div style={{ padding: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                      <div style={{ width: 36, height: 36, borderRadius: 8, background: r.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                        {r.id === 'super_admin' ? '👑' : r.id === 'admin' ? '🛡️' : '📚'}
                      </div>
                      <strong style={{ color: r.color }}>{r.label}</strong>
                    </div>
                    <ul style={{ paddingLeft: 16, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.8 }}>
                      {r.limits.map((l, i) => (
                        <li key={i} style={{ color: l.startsWith('Cannot') ? 'var(--danger)' : 'inherit' }}>{l}</li>
                      ))}
                    </ul>
                  </div>
                  {selectedRole === r.id && (
                    <div style={{
                      position: 'absolute', top: 10, right: 10,
                      width: 22, height: 22, borderRadius: '50%',
                      background: r.color, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#fff', fontSize: 13,
                    }}>✓</div>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={!email.trim() || !selectedRole || sending}
              style={{ padding: '12px 32px', fontSize: 15 }}
            >
              {sending ? 'Creating invite…' : '➕ Create Invite'}
            </button>
          </form>
        </div>
      )}

      {/* ── Pending Invites ── */}
      {activeTab === 'pending' && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">Pending Invites</span>
            <button className="btn btn-outline btn-sm" onClick={loadInvites}>↻</button>
          </div>
          {loadingInvites
            ? <div className="loading-wrap"><div className="spinner" /></div>
            : invites.length === 0
              ? <div className="empty-state"><div className="empty-state-icon">📬</div><div className="empty-state-text">No pending invites</div></div>
              : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Email</th><th>Role</th><th>Invited By</th><th>Created</th><th>Status</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {invites.map(inv => {
                        const rc = ROLES.find(r => r.id === inv.role);
                        return (
                          <tr key={inv.id}>
                            <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{inv.email}</td>
                            <td>
                              <span className="badge" style={{ background: rc?.bg, color: rc?.color }}>{rc?.label || inv.role}</span>
                            </td>
                            <td>{inv.invitedByName}</td>
                            <td>{fmtDate(inv.createdAt)}</td>
                            <td>
                              <span className={`badge ${inv.status === 'used' ? 'badge-green' : 'badge-gold'}`}>
                                {inv.status === 'used' ? '✓ Used' : '⏳ Pending'}
                              </span>
                            </td>
                            <td>
                              {inv.status === 'pending' && (
                                <button className="btn btn-sm" style={{ background: 'var(--danger-pale)', color: 'var(--danger)', border: 'none' }} onClick={() => revokeInvite(inv)}>
                                  Revoke
                                </button>
                              )}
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
      )}

      {/* ── Current Staff ── */}
      {activeTab === 'team' && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">Current Staff</span>
            <button className="btn btn-outline btn-sm" onClick={loadStaff}>↻</button>
          </div>
          {loadingStaff
            ? <div className="loading-wrap"><div className="spinner" /></div>
            : staff.length === 0
              ? <div className="empty-state"><div className="empty-state-icon">👥</div><div className="empty-state-text">No staff accounts found</div></div>
              : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Staff Member</th><th>Role</th><th>Joined</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {staff.map(s => {
                        const rc = ROLES.find(r => r.id === s.role);
                        const isSelf = s.id === profile?.uid;
                        return (
                          <tr key={s.id}>
                            <td>
                              <div className="user-cell">
                                <div className="avatar">{initials(s.fullName)}</div>
                                <div>
                                  <div style={{ fontWeight: 600 }}>{s.fullName}{isSelf && <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>(you)</span>}</div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.email}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="badge" style={{ background: rc?.bg || '#eee', color: rc?.color || '#333' }}>{rc?.label || s.role}</span>
                            </td>
                            <td>{fmtDate(s.createdAt)}</td>
                            <td>
                              {!isSelf && (
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <select
                                    className="input"
                                    style={{ padding: '4px 8px', fontSize: 12, height: 30 }}
                                    value={s.role}
                                    onChange={e => changeRole(s, e.target.value)}
                                  >
                                    {ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                                  </select>
                                  <button
                                    className="btn btn-sm"
                                    style={{ background: 'var(--danger-pale)', color: 'var(--danger)', border: 'none' }}
                                    onClick={() => removeStaff(s)}
                                    title="Remove from staff"
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}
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
      )}
    </div>
  );
}
