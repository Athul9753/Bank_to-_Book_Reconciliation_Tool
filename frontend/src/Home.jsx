import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { redirectToXero } from './api.js'

const HOME_STYLES = `
  .home {
    min-height: 100vh;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    position: relative;
    overflow: hidden;
  }

  /* Grid background */
  .home-grid {
    position: absolute; inset: 0;
    background-image:
      linear-gradient(var(--border) 1px, transparent 1px),
      linear-gradient(90deg, var(--border) 1px, transparent 1px);
    background-size: 48px 48px;
    opacity: 0.35;
    pointer-events: none;
  }

  /* Glow orb */
  .home-glow {
    position: absolute;
    top: -120px; left: 50%;
    transform: translateX(-50%);
    width: 700px; height: 500px;
    background: radial-gradient(ellipse, rgba(45,212,191,0.08) 0%, transparent 70%);
    pointer-events: none;
  }

  .home-inner {
    position: relative; z-index: 1;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 24px;
    text-align: center;
  }

  .home-eyebrow {
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--teal);
    margin-bottom: 20px;
    opacity: 0;
    animation: fadeUp 0.5s 0.1s ease forwards;
    display: flex; align-items: center; gap: 8px;
  }
  .home-eyebrow::before,
  .home-eyebrow::after {
    content: '';
    width: 32px; height: 1px;
    background: var(--teal-dim);
  }

  .home-title {
    font-family: var(--font-head);
    font-size: clamp(40px, 6vw, 68px);
    font-weight: 800;
    line-height: 1.05;
    letter-spacing: -2px;
    color: var(--text-1);
    max-width: 760px;
    opacity: 0;
    animation: fadeUp 0.5s 0.2s ease forwards;
  }
  .home-title span { color: var(--teal); }

  .home-desc {
    font-size: 16px;
    font-weight: 300;
    color: var(--text-2);
    max-width: 480px;
    line-height: 1.7;
    margin-top: 20px;
    opacity: 0;
    animation: fadeUp 0.5s 0.3s ease forwards;
  }

  .home-actions {
    display: flex; align-items: center; gap: 12px;
    margin-top: 40px;
    opacity: 0;
    animation: fadeUp 0.5s 0.4s ease forwards;
  }

  .btn-xero {
    display: inline-flex; align-items: center; gap: 10px;
    font-family: var(--font-body);
    font-size: 15px; font-weight: 600;
    padding: 14px 28px;
    border-radius: 10px;
    background: var(--teal);
    color: #0a0f14;
    border: none; cursor: pointer;
    transition: all 0.2s;
    position: relative; overflow: hidden;
  }
  .btn-xero::before {
    content: '';
    position: absolute; inset: 0;
    background: linear-gradient(135deg, rgba(255,255,255,0.1), transparent);
  }
  .btn-xero:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 8px 32px rgba(45,212,191,0.35);
  }
  .btn-xero:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
  .btn-xero svg { flex-shrink: 0; }

  .xero-logo {
    width: 22px; height: 22px;
    background: #1ab4d8;
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-family: var(--font-head);
    font-weight: 800;
    font-size: 13px;
    color: white;
  }

  .home-features {
    display: flex; gap: 0;
    margin-top: 72px;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    overflow: hidden;
    max-width: 860px; width: 100%;
    opacity: 0;
    animation: fadeUp 0.5s 0.55s ease forwards;
  }
  .home-feature {
    flex: 1;
    padding: 24px 28px;
    border-right: 1px solid var(--border);
    text-align: left;
    background: var(--bg-card);
  }
  .home-feature:last-child { border-right: none; }
  .feature-num {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--teal);
    margin-bottom: 10px;
  }
  .feature-title {
    font-family: var(--font-head);
    font-size: 15px;
    font-weight: 700;
    color: var(--text-1);
    margin-bottom: 6px;
  }
  .feature-desc {
    font-size: 12px;
    color: var(--text-3);
    line-height: 1.6;
  }


  .connecting-overlay {
    position: fixed; inset: 0;
    background: rgba(13,17,23,0.85);
    display: flex; align-items: center; justify-content: center;
    z-index: 999;
    backdrop-filter: blur(4px);
  }
  .connecting-box {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: 40px 48px;
    text-align: center;
    display: flex; flex-direction: column; align-items: center; gap: 16px;
  }
  .connecting-box .spinner { width: 32px; height: 32px; border-width: 3px; }
  .connecting-title {
    font-family: var(--font-head);
    font-size: 18px; font-weight: 700;
    color: var(--text-1);
  }
  .connecting-sub { font-size: 13px; color: var(--text-2); }
`

const FEATURES = [
  { num: '01', title: 'Connect Xero', desc: 'Securely link your Xero Demo Company via OAuth 2.0 in one click.' },
  { num: '02', title: 'Upload Bank CSV', desc: 'Drop in any messy bank export — dates, currencies, duplicates handled.' },
  { num: '03', title: 'Auto-Match & Review', desc: 'Confidence-scored matches. Approve, reject, or link manually.' },
  { num: '04', title: 'Export Report', desc: 'Download a full reconciliation summary as Excel or PDF.' },
]

export default function Home() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleConnect() {
    setLoading(true)
    setError('')
    try {
      // Fetches the auth URL from the backend then does window.location.href = url
      // Browser navigates to Xero login → Xero calls /auth/xero/callback →
      // backend redirects to FRONTEND_DASHBOARD_URL
      await redirectToXero()
      // (page navigates away — code below only runs if something went wrong)
    } catch (err) {
      setLoading(false)
      setError(err.message || 'Could not reach the backend. Is it running on port 8000?')
    }
  }


  return (
    <>
      <style>{HOME_STYLES}</style>
      {loading && (
        <div className="connecting-overlay">
          <div className="connecting-box">
            <div className="spinner" />
            <div className="connecting-title">Connecting to Xero…</div>
            <div className="connecting-sub">You'll be redirected to authorize your account</div>
          </div>
        </div>
      )}
      <div className="home">
        <div className="home-grid" />
        <div className="home-glow" />

        <div className="home-inner">
          <div className="home-eyebrow">Bank-to-Books Reconciliation</div>

          <h1 className="home-title">
            Match every transaction.<br />
            <span>Close every month.</span>
          </h1>

          <p className="home-desc">
            Connect your Xero account, upload a bank statement, and let the engine
            automatically reconcile your records — flagging gaps, duplicates, and mismatches.
          </p>

          <div className="home-actions">
            <button className="btn-xero" onClick={handleConnect} disabled={loading}>
              <span className="xero-logo">X</span>
              Connect to Xero
            </button>
          </div>

          {error && (
            <div style={{
              marginTop: 16,
              background: 'rgba(248,81,73,0.08)',
              border: '1px solid rgba(248,81,73,0.25)',
              borderRadius: 8,
              padding: '10px 16px',
              color: 'var(--red)',
              fontSize: 13,
              maxWidth: 480,
            }}>
              ⚠ {error}
            </div>
          )}

          <div className="home-features">
            {FEATURES.map(f => (
              <div className="home-feature" key={f.num}>
                <div className="feature-num">{f.num}</div>
                <div className="feature-title">{f.title}</div>
                <div className="feature-desc">{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
