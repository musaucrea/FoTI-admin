import React, { useState } from 'react';
import { OTP_BACKEND } from '../config';

const MIN_PASSWORD_LEN = 8; // matches api/reset-password.js

async function callReset(body) {
  let res;
  try {
    res = await fetch(`${OTP_BACKEND}/api/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export default function ResetPassword({ initialEmail, onCancel, onDone }) {
  const [email, setEmail]       = useState(initialEmail);
  const [token, setToken]       = useState('');
  const [code, setCode]         = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [error, setError]       = useState('');
  const [busy, setBusy]         = useState(false);

  const cleanEmail = email.trim().toLowerCase();

  const run = async (work) => {
    setError('');
    setBusy(true);
    try {
      await work();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (e) => {
    e.preventDefault();
    run(async () => {
      const data = await callReset({ action: 'send', email: cleanEmail });
      setToken(data.token);
    });
  };

  const changePassword = (e) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LEN) {
      setError(`Password must be at least ${MIN_PASSWORD_LEN} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    run(async () => {
      await callReset({ action: 'reset', email: cleanEmail, token, code, newPassword: password });
      onDone(cleanEmail);
    });
  };

  const restart = () => {
    setToken('');
    setCode('');
    setError('');
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-title">Reset password</h1>
        <p className="login-sub">
          {token
            ? `Enter the 6-digit code sent to ${cleanEmail}, then choose a new password.`
            : 'We will email you a 6-digit code.'}
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        {!token ? (
          <form key="send" onSubmit={sendCode}>
            <div className="form-group">
              <label className="label" htmlFor="reset-email">Email address</label>
              <input id="reset-email" className="input" type="email" autoComplete="username"
                value={email} onChange={e => setEmail(e.target.value)} required autoFocus />
            </div>
            <button className="btn btn-primary" type="submit" disabled={busy}
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form key="reset" onSubmit={changePassword}>
            <input type="email" autoComplete="username" value={cleanEmail} readOnly hidden />
            <div className="form-group">
              <label className="label" htmlFor="reset-code">Code</label>
              <input id="reset-code" className="input" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} value={code}
                onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ''))} required autoFocus />
            </div>
            <div className="form-group">
              <label className="label" htmlFor="reset-new">New password</label>
              <input id="reset-new" className="input" type="password" autoComplete="new-password"
                value={password} onChange={e => setPassword(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="label" htmlFor="reset-confirm">Repeat new password</label>
              <input id="reset-confirm" className="input" type="password" autoComplete="new-password"
                value={confirm} onChange={e => setConfirm(e.target.value)} required />
            </div>
            <button className="btn btn-primary" type="submit" disabled={busy}
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
              {busy ? 'Saving…' : 'Change password'}
            </button>
            <button className="btn btn-outline" type="button" onClick={restart} disabled={busy}
              style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}>
              Send a new code
            </button>
          </form>
        )}

        <button className="btn btn-outline" type="button" onClick={onCancel} disabled={busy}
          style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}>
          Back to sign in
        </button>
      </div>
    </div>
  );
}
