import React from 'react';

export default function Sidebar({ active, onNavigate, onLogout, profile, pendingCount, verifyCount, isSuperAdmin }) {
  const NAV = [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'tours',     icon: '🗺️',  label: 'Tours',    badge: 'pending' },
    { id: 'verifications', icon: '🏨', label: 'Businesses', badge: 'verify' },
    { id: 'students',  icon: '🎓',  label: 'Students' },
    { id: 'users',     icon: '👥',  label: 'Users' },
    { id: 'bookings',  icon: '📅',  label: 'Bookings' },
    ...(isSuperAdmin ? [{ id: 'staff', icon: '🛡️', label: 'Staff' }] : []),
    { id: 'visits',    icon: '📈',  label: 'Website Visits' },
    { id: 'activity',  icon: '⚡',  label: 'Activity Log' },
  ];

  const roleLabel = profile?.role === 'super_admin' ? 'Super Admin'
    : profile?.role === 'admin' ? 'Admin' : 'Lecturer';

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-circle">FoTI</div>
        <div>
          <div className="sidebar-logo-text">FoTI Admin</div>
          <div className="sidebar-logo-sub">Portal</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV.map(({ id, icon, label, badge }) => (
          <button
            key={id}
            className={`nav-item${active === id ? ' active' : ''}`}
            onClick={() => onNavigate(id)}
          >
            <span className="nav-icon">{icon}</span>
            {label}
            {badge === 'pending' && pendingCount > 0 && (
              <span className="badge" style={{ marginLeft: 'auto' }}>{pendingCount}</span>
            )}
            {badge === 'verify' && verifyCount > 0 && (
              <span className="badge" style={{ marginLeft: 'auto' }}>{verifyCount}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user">
          <strong>{profile?.fullName || 'Admin'}</strong>
          <span style={{ fontSize: 11, opacity: 0.7 }}>{roleLabel}</span>
          <span style={{ fontSize: 11, opacity: 0.6 }}>{profile?.email}</span>
        </div>
        <button className="logout-btn" onClick={onLogout}>↩ Sign Out</button>
      </div>
    </div>
  );
}
