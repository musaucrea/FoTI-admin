import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ToursPage from './pages/ToursPage';
import StudentsPage from './pages/StudentsPage';
import UsersPage from './pages/UsersPage';
import BookingsPage from './pages/BookingsPage';
import ActivityPage from './pages/ActivityPage';
import Sidebar from './components/Sidebar';

export default function App() {
  const [user, setUser]       = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage]       = useState('dashboard');
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const snap = await getDoc(doc(db, 'users', u.uid));
        const p = snap.data();
        if (p?.role === 'lecturer' || p?.role === 'admin') {
          setUser(u);
          setProfile(p);
        } else {
          // Not an admin/lecturer — sign them out
          await signOut(auth);
          setUser(null);
          setProfile(null);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  const handleLogout = () => {
    signOut(auth);
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) return <LoginPage />;

  const pages = {
    dashboard: <DashboardPage onPendingCount={setPendingCount} />,
    tours:     <ToursPage />,
    students:  <StudentsPage />,
    users:     <UsersPage />,
    bookings:  <BookingsPage />,
    activity:  <ActivityPage />,
  };

  const titles = {
    dashboard: 'Dashboard',
    tours:     'Tour Management',
    students:  'Student Verification',
    users:     'Users',
    bookings:  'Bookings',
    activity:  'Activity Log',
  };

  return (
    <div className="layout">
      <Sidebar
        active={page}
        onNavigate={setPage}
        onLogout={handleLogout}
        profile={profile}
        pendingCount={pendingCount}
      />
      <div className="main">
        <div className="topbar">
          <span className="topbar-title">{titles[page]}</span>
          <div className="topbar-right">
            <span className="topbar-time">{new Date().toLocaleDateString('en-KE', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}</span>
            <span className="badge badge-green">{profile?.role === 'admin' ? 'Admin' : 'Lecturer'}</span>
          </div>
        </div>
        <div className="page-content">
          {pages[page]}
        </div>
      </div>
    </div>
  );
}
