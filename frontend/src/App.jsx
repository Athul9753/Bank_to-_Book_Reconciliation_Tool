// 

import React, { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, NavLink, useNavigate, useLocation } from 'react-router-dom'
import Home from './Home.jsx'
import Dashboard from './Dashboard.jsx'
// import Match     from './Match.jsx'

const GLOBAL_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:        #0d1117;
    --bg-panel:  #161b22;
    --bg-card:   #1c2230;
    --border:    #2a3441;
    --border-hi: #3d4f63;

    --text-1: #e6edf3;
    --text-2: #8b949e;
    --text-3: #4d5966;

    --teal:      #2dd4bf;
    --teal-dim:  #1a8073;
    --teal-glow: rgba(45, 212, 191, 0.12);

    --green:  #3fb950;
    --amber:  #d29922;
    --red:    #f85149;
    --blue:   #58a6ff;

    --font-head: 'Syne', sans-serif;
    --font-body: 'DM Sans', sans-serif;
    --font-mono: 'IBM Plex Mono', monospace;

    --radius:   8px;
    --radius-lg: 14px;
    --shadow:   0 4px 24px rgba(0,0,0,0.4);
  }

  html, body, #root {
    height: 100%;
    background: var(--bg);
    color: var(--text-1);
    font-family: var(--font-body);
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
  }

  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--border-hi); border-radius: 99px; }

  a { text-decoration: none; color: inherit; }

  .app-shell {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  /* ── NAV ── */
  .nav {
    position: sticky; top: 0; z-index: 100;
    display: flex; align-items: center; gap: 0;
    height: 56px;
    background: rgba(13,17,23,0.85);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
    padding: 0 32px;
  }
  .nav-brand {
    font-family: var(--font-head);
    font-weight: 800;
    font-size: 16px;
    letter-spacing: -0.4px;
    color: var(--text-1);
    margin-right: 40px;
    display: flex; align-items: center; gap: 8px;
  }
  .nav-brand-dot {
    width: 8px; height: 8px;
    background: var(--teal);
    border-radius: 50%;
    box-shadow: 0 0 8px var(--teal);
  }
  .nav-links { display: flex; gap: 4px; }
  .nav-link {
    font-size: 13px;
    font-weight: 500;
    color: var(--text-2);
    padding: 6px 14px;
    border-radius: 6px;
    transition: color 0.15s, background 0.15s;
  }
  .nav-link:hover  { color: var(--text-1); background: var(--bg-panel); }
  .nav-link.active { color: var(--teal); background: var(--teal-glow); }
  .nav-spacer { flex: 1; }
  .nav-badge {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--text-3);
    border: 1px solid var(--border);
    padding: 3px 8px;
    border-radius: 99px;
  }

  /* ── MAIN ── */
  .page-content {
    flex: 1;
    padding: 40px 32px;
    max-width: 1320px;
    width: 100%;
    margin: 0 auto;
  }

  /* ── SHARED PRIMITIVES ── */
  .page-title {
    font-family: var(--font-head);
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.5px;
    color: var(--text-1);
  }
  .page-sub {
    font-size: 14px;
    color: var(--text-2);
    margin-top: 4px;
  }
  .section-label {
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-3);
    margin-bottom: 12px;
  }
  .card {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }
  .card-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border);
  }
  .card-title {
    font-family: var(--font-head);
    font-size: 14px;
    font-weight: 700;
    color: var(--text-1);
  }

  /* ── TABLE ── */
  .data-table { width: 100%; border-collapse: collapse; }
  .data-table th {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-3);
    text-align: left;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
    background: var(--bg-panel);
    font-weight: 500;
  }
  .data-table td {
    padding: 11px 16px;
    border-bottom: 1px solid var(--border);
    color: var(--text-2);
    font-size: 13px;
    transition: background 0.12s;
  }
  .data-table tr:last-child td { border-bottom: none; }
  .data-table tbody tr:hover td { background: rgba(255,255,255,0.02); }
  .data-table td.mono {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--text-1);
  }
  .data-table td.amount-pos { color: var(--green); font-family: var(--font-mono); font-size: 12px; }
  .data-table td.amount-neg { color: var(--red);   font-family: var(--font-mono); font-size: 12px; }

  /* ── BADGE ── */
  .badge {
    display: inline-flex; align-items: center; gap: 4px;
    font-family: var(--font-mono);
    font-size: 11px; font-weight: 500;
    padding: 2px 8px;
    border-radius: 99px;
  }
  .badge-green  { background: rgba(63,185,80,0.12);  color: var(--green); }
  .badge-amber  { background: rgba(210,153,34,0.12); color: var(--amber); }
  .badge-red    { background: rgba(248,81,73,0.12);  color: var(--red);   }
  .badge-blue   { background: rgba(88,166,255,0.12); color: var(--blue);  }
  .badge-teal   { background: var(--teal-glow);      color: var(--teal);  }

  /* ── BUTTONS ── */
  .btn {
    display: inline-flex; align-items: center; gap: 8px;
    font-family: var(--font-body);
    font-size: 13px; font-weight: 500;
    padding: 8px 18px;
    border-radius: var(--radius);
    border: none; cursor: pointer;
    transition: all 0.15s;
    white-space: nowrap;
  }
  .btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-primary {
    background: var(--teal);
    color: #0d1117;
  }
  .btn-primary:hover:not(:disabled) {
    background: #38e8d4;
    box-shadow: 0 0 16px rgba(45,212,191,0.3);
  }
  .btn-ghost {
    background: transparent;
    color: var(--text-2);
    border: 1px solid var(--border);
  }
  .btn-ghost:hover:not(:disabled) {
    color: var(--text-1);
    border-color: var(--border-hi);
    background: var(--bg-panel);
  }
  .btn-danger {
    background: rgba(248,81,73,0.1);
    color: var(--red);
    border: 1px solid rgba(248,81,73,0.2);
  }
  .btn-danger:hover:not(:disabled) { background: rgba(248,81,73,0.18); }

  /* ── SPINNER ── */
  @keyframes spin { to { transform: rotate(360deg); } }
  .spinner {
    width: 16px; height: 16px;
    border: 2px solid var(--border);
    border-top-color: var(--teal);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  /* ── DIVIDER ── */
  .divider {
    border: none;
    border-top: 1px solid var(--border);
    margin: 32px 0;
  }

  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(12px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  .fade-up { animation: fadeUp 0.4s ease forwards; }
  .fade-up-2 { animation: fadeUp 0.4s 0.1s ease both; }
  .fade-up-3 { animation: fadeUp 0.4s 0.2s ease both; }
  .fade-up-4 { animation: fadeUp 0.4s 0.3s ease both; }
`

function Nav() {
  const location = useLocation()
  const isHome = location.pathname === '/'

  if (isHome) return null

  return (
    <nav className="nav">
      <div className="nav-brand">
        <span className="nav-brand-dot" />
        Bank-to-Books
      </div>
      <div className="nav-links">
        <NavLink to="/dashboard" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
          Dashboard
        </NavLink>
        <NavLink to="/match" className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
          Match Results
        </NavLink>
      </div>
      <div className="nav-spacer" />
      <span className="nav-badge">Demo Mode</span>
    </nav>
  )
}

export default function App() {
  return (
    <>
      <style>{GLOBAL_STYLES}</style>
      <BrowserRouter>
        <div className="app-shell">
          <Nav />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/dashboard" element={<Dashboard />} />
            {/*<Route path="/match"     element={<Match />}     />*/}
          </Routes>
        </div>
      </BrowserRouter>
    </>
  )
}
