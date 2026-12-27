import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import ResetPassword from './ResetPassword';

export default function LoginPage() {
  const [email, setEmail]     = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(err.code === 'auth/invalid-credential'
        ? 'Invalid email or password.'
        : 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (resetting) {
    return (
      <ResetPassword
        initialEmail={email}
        onCancel={() => setResetting(false)}
        onDone={(resetEmail) => {
          setEmail(resetEmail);
          setPassword('');
          setError('');
          setNotice('Password changed. Sign in with your new password.');
          setResetting(false);
        }}
      />
    );
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <div className="login-logo-circle">FoTI</div>
          <div>
            <div className="login-logo-text">FoTI Admin</div>
            <div className="login-logo-sub">Lecturer &amp; Administrator Portal</div>
          </div>
        </div>

        <h1 className="login-title">Welcome back</h1>
        <p className="login-sub">Sign in with your FoTI Lecturer or Admin account.</p>

        {error && <div className="alert alert-error">{error}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="label">Email address</label>
            <input
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@foundationsoftourism.com"
              required
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>
          <button
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
            type="submit"
            disabled={loading}
          >
            {loading ? 'Signing in…' : 'Sign In →'}
          </button>
        </form>

        <button
          className="btn btn-outline"
          style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}
          type="button"
          onClick={() => setResetting(true)}
        >
          Forgot password?
        </button>

        <p style={{ marginTop: 20, fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
          Access restricted to FoTI Lecturers and Administrators only.
        </p>
      </div>
    </div>
  );
}
