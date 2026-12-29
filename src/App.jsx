import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ToursPage from './pages/ToursPage';
import StudentsPage from './pages/StudentsPage';
import UsersPage from './pages/UsersPage';
import BookingsPage from './pages/BookingsPage';
import ActivityPage from './pages/ActivityPage';
import VisitsPage from './pages/VisitsPage';
import StaffPage from './pages/StaffPage';
import VerificationsPage from './pages/VerificationsPage';
import Sidebar from './components/Sidebar';
import { OTP_BACKEND } from './config';

const ALLOWED_ROLES = ['lecturer', 'admin', 'super_admin'];
const OTP_LENGTH    = 6;
const RESEND_SECS   = 60;

// ── OTP verification step ────────────────────────────────
function OtpStep({ user, profile, onVerified, onCancel }) {
  const [digits,  setDigits]  = useState(Array(OTP_LENGTH).fill(''));
  const [token,   setToken]   = useState(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error,   setError]   = useState('');
  const [timer,   setTimer]   = useState(0);
  const inputRefs = useRef([]);
  const autoSent  = useRef(false);
  const timerRef  = useRef(null);

  const startTimer = () => {
    setTimer(RESEND_SECS);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimer(t => { if (t <= 1) { clearInterval(timerRef.current); return 0; } return t - 1; });
    }, 1000);
  };
  useEffect(() => () => clearInterval(timerRef.current), []);

  const sendCode = async () => {
    setSending(true);
    setError('');
    try {
      const res = await fetch(`${OTP_BACKEND}/api/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: user.uid, channel: 'email', contact: user.email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send code');
      setToken(data.token);
      startTimer();
      setTimeout(() => inputRefs.current[0]?.focus(), 200);
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (autoSent.current) return;
    autoSent.current = true;
    sendCode();
  }, []);

  const handleDigit = (val, i) => {
    const d = val.replace(/[^0-9]/g, '').slice(-1);
    const next = [...digits]; next[i] = d; setDigits(next);
    if (d && i < OTP_LENGTH - 1) inputRefs.current[i + 1]?.focus();
  };
  const handleKeyDown = (e, i) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) inputRefs.current[i - 1]?.focus();
  };

  const fullCode = digits.join('');

  const verify = async () => {
    if (fullCode.length < OTP_LENGTH) { setError('Enter the full 6-digit code.'); return; }
    setVerifying(true);
    setError('');
    try {
      const res = await fetch(`${OTP_BACKEND}/api/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: user.uid, code: fullCode, token }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) throw new Error(data.error || 'Invalid code');
      onVerified();
    } catch (e) {
      setError(e.message);
      setDigits(Array(OTP_LENGTH).fill(''));
      setTimeout(() => inputRefs.current[0]?.focus(), 100);
    } finally {
      setVerifying(false);
    }
  };

  const roleName = profile?.role === 'super_admin' ? 'Super Admin' : profile?.role === 'admin' ? 'Admin' : 'Lecturer';

  return (
    <div className="login-page">
      <div className="login-card" style={{ maxWidth: 440 }}>
        <div className="login-logo">
          <div className="login-logo-circle">🔐</div>
          <div>
            <div className="login-logo-text">Two-step verification</div>
            <div className="login-logo-sub">FoTI Admin · {roleName}</div>
          </div>
        </div>

        <h1 className="login-title" style={{ fontSize: 22 }}>Check your email</h1>
        <p className="login-sub">
          A 6-digit code was sent to <strong>{user.email}</strong>.
          Enter it below to access the admin panel.
        </p>

        {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', margin: '24px 0' }}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={r => inputRefs.current[i] = r}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={d}
              onChange={e => handleDigit(e.target.value, i)}
              onKeyDown={e => handleKeyDown(e, i)}
              style={{
                width: 48, height: 58, textAlign: 'center',
                fontSize: 24, fontWeight: 700, borderRadius: 10,
                border: `2px solid ${d ? 'var(--green-mid)' : 'var(--border)'}`,
                background: d ? 'var(--green-pale)' : 'var(--white)',
                outline: 'none', transition: 'border-color .15s',
              }}
            />
          ))}
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
          onClick={verify}
          disabled={verifying || fullCode.length < OTP_LENGTH}
        >
          {verifying ? 'Verifying…' : 'Verify & Enter →'}
        </button>

        <div style={{ textAlign: 'center', fontSize: 13 }}>
          {timer > 0
            ? <span style={{ color: 'var(--text-muted)' }}>
                Resend in {String(Math.floor(timer / 60)).padStart(2,'0')}:{String(timer % 60).padStart(2,'0')}
              </span>
            : <button
                className="btn btn-outline btn-sm"
                onClick={sendCode}
                disabled={sending}
                style={{ margin: '0 auto' }}
              >
                {sending ? 'Sending…' : "Didn't receive it? Resend"}
              </button>
          }
        </div>

        <button
          onClick={onCancel}
          style={{ display: 'block', margin: '16px auto 0', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 13 }}
        >
          ← Back to login
        </button>
      </div>
    </div>
  );
}

// ── Main app ─────────────────────────────────────────────
export default function App() {
  const [user, setUser]           = useState(null);
  const [profile, setProfile]     = useState(null);
  const [loading, setLoading]     = useState(true);
  const [otpVerified, setOtpVerified] = useState(false);
  const [page, setPage]           = useState('dashboard');
  const [pendingCount, setPendingCount] = useState(0);
  const [verifyCount, setVerifyCount]   = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const snap = await getDoc(doc(db, 'users', u.uid));
        const p = snap.data();
        if (ALLOWED_ROLES.includes(p?.role)) {
          setUser(u);
          setProfile(p);
          setOtpVerified(false); // always require OTP on each login
        } else {
          await signOut(auth);
          setUser(null);
          setProfile(null);
        }
      } else {
        setUser(null);
        setProfile(null);
        setOtpVerified(false);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  // Badge for the business-verification queue. Re-reads on page change so the
  // count drops as soon as an admin clears someone from the queue.
  useEffect(() => {
    if (!user) return;
    getDocs(query(collection(db, 'users'), where('verificationStatus', '==', 'pending')))
      .then((snap) => setVerifyCount(snap.size))
      .catch(() => {});
  }, [user, page]);

  const handleLogout = () => signOut(auth);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) return <LoginPage />;

  // OTP gate — always required on login
  if (!otpVerified) {
    return (
      <OtpStep
        user={user}
        profile={profile}
        onVerified={() => setOtpVerified(true)}
        onCancel={handleLogout}
      />
    );
  }

  const isSuperAdmin = profile?.role === 'super_admin';

  const pages = {
    dashboard: <DashboardPage onPendingCount={setPendingCount} />,
    tours:     <ToursPage />,
    verifications: <VerificationsPage />,
    students:  <StudentsPage />,
    users:     <UsersPage profile={profile} />,
    bookings:  <BookingsPage />,
    staff:     <StaffPage profile={profile} />,
    activity:  <ActivityPage />,
    visits:    <VisitsPage />,
  };

  const titles = {
    dashboard: 'Dashboard',
    tours:     'Tour Management',
    verifications: 'Business Verification',
    students:  'Student Verification',
    users:     'Users',
    bookings:  'Bookings',
    staff:     'Staff Management',
    activity:  'Activity Log',
    visits:    'Website Visits',
  };

  const roleLabel = profile?.role === 'super_admin' ? 'Super Admin' : profile?.role === 'admin' ? 'Admin' : 'Lecturer';
  const roleBadgeClass = profile?.role === 'super_admin' ? 'badge-red' : profile?.role === 'admin' ? 'badge-gold' : 'badge-green';

  return (
    <div className="layout">
      <Sidebar
        active={page}
        onNavigate={setPage}
        onLogout={handleLogout}
        profile={profile}
        pendingCount={pendingCount}
        verifyCount={verifyCount}
        isSuperAdmin={isSuperAdmin}
      />
      <div className="main">
        <div className="topbar">
          <span className="topbar-title">{titles[page]}</span>
          <div className="topbar-right">
            <span className="topbar-time">
              {new Date().toLocaleDateString('en-KE', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
            </span>
            <span className={`badge ${roleBadgeClass}`}>{roleLabel}</span>
          </div>
        </div>
        <div className="page-content">
          {pages[page] || pages.dashboard}
        </div>
      </div>
    </div>
  );
}
