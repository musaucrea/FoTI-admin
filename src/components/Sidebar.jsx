import React from 'react';

const NAV = [
  { id: 'dashboard', icon: '📊', label: 'Dashboard' },
  { id: 'tours',     icon: '🗺️',  label: 'Tours',    badge: 'pending' },
  { id: 'students',  icon: '🎓',  label: 'Students' },
  { id: 'users',     icon: '👥',  label: 'Users' },
  { id: 'bookings',  icon: '📅',  label: 'Bookings' },
  { id: 'activity',  icon: '⚡',  label: 'Activity Log' },
];

export default function Sidebar({ active, onNavigate, onLogout, profile, pendingCount }) {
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
              <span className="badge">{pendingCount}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-user">
          <strong>{profile?.fullName || 'Admin'}</strong>
          {profile?.email}
        </div>
        <button className="logout-btn" onClick={onLogout}>↩ Sign Out</button>
      </div>
    </div>
  );
}
