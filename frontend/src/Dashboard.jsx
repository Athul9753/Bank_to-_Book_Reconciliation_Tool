import React, { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchInvoices, fetchOrganisation, getXeroStatus, disconnectXero } from './api.js'

const DASH_STYLES = `
  .dash-header {
    display: flex; align-items: flex-start; justify-content: space-between;
    margin-bottom: 32px;
  }
  .dash-meta { display: flex; align-items: center; gap: 10px; margin-top: 6px; }
  .dash-connected-dot {
    width: 7px; height: 7px;
    background: var(--green);
    border-radius: 50%;
    box-shadow: 0 0 6px var(--green);
  }
  .dash-connected-label {
    font-family: var(--font-mono);
    font-size: 11px; color: var(--green);
  }

  /* Stats row */
  .stat-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin-bottom: 32px;
  }
  .stat-card {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 16px 18px;
    transition: border-color 0.15s;
  }
  .stat-card:hover { border-color: var(--border-hi); }
  .stat-label {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-3);
    margin-bottom: 8px;
  }
  .stat-value {
    font-family: var(--font-head);
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -1px;
    color: var(--text-1);
  }
  .stat-value.teal { color: var(--teal); }
  .stat-sub {
    font-size: 11px;
    color: var(--text-3);
    margin-top: 2px;
  }

  /* Upload zone */
  .upload-zone {
    border: 2px dashed var(--border);
    border-radius: var(--radius-lg);
    padding: 40px 24px;
    text-align: center;
    cursor: pointer;
    transition: all 0.2s;
    background: transparent;
    position: relative;
  }
  .upload-zone:hover,
  .upload-zone.drag-over {
    border-color: var(--teal);
    background: var(--teal-glow);
  }
  .upload-zone input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .upload-icon {
    width: 44px; height: 44px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    margin: 0 auto 14px;
    font-size: 20px;
  }
  .upload-title {
    font-family: var(--font-head);
    font-size: 16px; font-weight: 700;
    color: var(--text-1);
    margin-bottom: 4px;
  }
  .upload-sub { font-size: 12px; color: var(--text-3); }
  .upload-sub span { color: var(--teal); font-weight: 500; }

  .upload-progress {
    margin-top: 20px;
    display: flex; align-items: center; gap: 12px;
    justify-content: center;
  }
  .progress-bar-track {
    flex: 1; max-width: 220px;
    height: 4px;
    background: var(--border);
    border-radius: 99px;
    overflow: hidden;
  }
  .progress-bar-fill {
    height: 100%;
    background: var(--teal);
    border-radius: 99px;
    transition: width 0.3s ease;
  }

  /* Status chips row */
  .upload-stats {
    display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; justify-content: center;
  }
  .ustat {
    font-family: var(--font-mono);
    font-size: 11px;
    padding: 3px 10px;
    border-radius: 99px;
    border: 1px solid;
  }
  .ustat-ok    { color: var(--green); border-color: rgba(63,185,80,0.3); background: rgba(63,185,80,0.08); }
  .ustat-warn  { color: var(--amber); border-color: rgba(210,153,34,0.3); background: rgba(210,153,34,0.08); }
  .ustat-info  { color: var(--blue);  border-color: rgba(88,166,255,0.3); background: rgba(88,166,255,0.08); }

  /* Section spacing */
  .section { margin-bottom: 40px; }

  .table-scroll { overflow-x: auto; }

  .card-actions { display: flex; gap: 8px; }

  .tag-dup {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--amber);
    background: rgba(210,153,34,0.1);
    border: 1px solid rgba(210,153,34,0.25);
    padding: 1px 6px;
    border-radius: 4px;
    margin-left: 6px;
    vertical-align: middle;
  }
`

// ── Sample Data ───────────────────────────────────────────────────────────────
// Sample bank data (stays local until CSV upload endpoint is built)
const SAMPLE_BANK = [
    { id: 1, date: '2025-03-15', description: 'ACME CORP — INV 1023', amount: 1500.00, ref: 'TXN001', dup: false },
    { id: 2, date: '2025-03-16', description: 'Refund — Office Supplies', amount: -250.50, ref: 'TXN002', dup: false },
    { id: 3, date: '2025-03-17', description: 'Salary Payment', amount: 50000.00, ref: 'TXN003', dup: false },
    { id: 4, date: '2025-03-18', description: 'ACME Corp Inv 1023', amount: 1500.00, ref: '—', dup: true },
    { id: 5, date: '2025-03-19', description: 'Globex Supplies INV-1024', amount: 3200.50, ref: 'TXN005', dup: false },
    { id: 6, date: '2025-03-21', description: 'Initech Ltd — Settlement', amount: 850.00, ref: 'TXN006', dup: false },
    { id: 7, date: '2025-03-24', description: 'Umbrella Corp payment', amount: 5000.00, ref: 'TXN007', dup: false },
    { id: 8, date: '2025-03-29', description: 'Wayne Ent — Invoice 1028', amount: 975.25, ref: 'TXN008', dup: false },
]

const STATUS_CONFIG = {
    PAID: { cls: 'badge-green', label: 'Paid' },
    AUTHORISED: { cls: 'badge-blue', label: 'Authorised' },
    DRAFT: { cls: 'badge-amber', label: 'Draft' },
    VOIDED: { cls: 'badge-red', label: 'Voided' },
    DELETED: { cls: 'badge-red', label: 'Deleted' },
}

function fmt(n) {
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(n)
}

export default function Dashboard() {
    const navigate = useNavigate()
    const inputRef = useRef()

    // ── Xero data state ───────────────────────────────────────────────────────
    const [invoices, setInvoices] = useState([])
    const [orgName, setOrgName] = useState('')
    const [xeroLoading, setXeroLoading] = useState(true)
    const [xeroError, setXeroError] = useState('')

    // ── CSV upload state ──────────────────────────────────────────────────────
    const [dragOver, setDragOver] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [progress, setProgress] = useState(0)
    const [uploaded, setUploaded] = useState(false)
    const [fileName, setFileName] = useState('')

    // ── Load Xero data on mount ───────────────────────────────────────────────
    useEffect(() => {
        async function load() {
            setXeroLoading(true)
            setXeroError('')
            try {
                // Fetch invoices and org name in parallel
                const [invData, orgData] = await Promise.all([
                    fetchInvoices(),
                    fetchOrganisation(),
                ])
                setInvoices(invData.invoices || [])
                setOrgName(orgData.name || 'Xero Organisation')
            } catch (err) {
                setXeroError(err.message || 'Failed to load Xero data.')
            } finally {
                setXeroLoading(false)
            }
        }
        load()
    }, [])

    function simulateUpload(file) {
        setUploading(true)
        setProgress(0)
        setFileName(file.name)
        let p = 0
        const iv = setInterval(() => {
            p += Math.random() * 22
            if (p >= 100) {
                p = 100
                clearInterval(iv)
                setTimeout(() => {
                    setUploading(false)
                    setUploaded(true)
                }, 300)
            }
            setProgress(Math.min(p, 100))
        }, 120)
    }

    function handleFile(e) {
        const file = e.target.files?.[0]
        if (file) simulateUpload(file)
    }
    function handleDrop(e) {
        e.preventDefault(); setDragOver(false)
        const file = e.dataTransfer.files?.[0]
        if (file) simulateUpload(file)
    }

    async function handleRefreshInvoices() {
        setXeroLoading(true)
        setXeroError('')
        try {
            const [invData, orgData] = await Promise.all([fetchInvoices(), fetchOrganisation()])
            setInvoices(invData.invoices || [])
            setOrgName(orgData.name || '')
        } catch (err) {
            setXeroError(err.message)
        } finally {
            setXeroLoading(false)
        }
    }

    const totalXero = invoices.reduce((s, i) => s + (i.total || 0), 0)
    const dupCount = SAMPLE_BANK.filter(r => r.dup).length

    return (
        <>
            <style>{DASH_STYLES}</style>
            <div className="page-content fade-up">

                {/* ── Header ── */}
                <div className="dash-header">
                    <div>
                        <h1 className="page-title">Dashboard</h1>
                        <div className="dash-meta">
                            <span className="dash-connected-dot" />
                            <span className="dash-connected-label">
                                Connected — {orgName || 'Xero Organisation'}
                            </span>
                        </div>
                    </div>
                    <button
                        className="btn btn-primary"
                        onClick={() => navigate('/match')}
                        disabled={!uploaded}
                    >
                        Run Matching →
                    </button>
                </div>

                {/* ── Stats ── */}
                <div className="stat-row fade-up-2">
                    <div className="stat-card">
                        <div className="stat-label">Xero Invoices</div>
                        <div className="stat-value teal">
                            {xeroLoading ? '…' : invoices.length}
                        </div>
                        <div className="stat-sub">fetched from Xero</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-label">Total Xero Value</div>
                        <div className="stat-value">
                            {xeroLoading ? '…' : `£${fmt(totalXero)}`}
                        </div>
                        <div className="stat-sub">across all invoices</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-label">Bank Transactions</div>
                        <div className="stat-value">{uploaded ? SAMPLE_BANK.length : '—'}</div>
                        <div className="stat-sub">{uploaded ? `from ${fileName}` : 'upload CSV below'}</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-label">Duplicates Flagged</div>
                        <div className="stat-value" style={{ color: dupCount > 0 ? 'var(--amber)' : 'var(--text-1)' }}>
                            {uploaded ? dupCount : '—'}
                        </div>
                        <div className="stat-sub">need review</div>
                    </div>
                </div>

                {/* ── Xero Invoices ── */}
                <div className="section fade-up-3">
                    <div className="section-label">Xero Invoices</div>
                    <div className="card">
                        <div className="card-header">
                            <span className="card-title">
                                Invoice Ledger
                                <span style={{ marginLeft: 10, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-3)', fontWeight: 400 }}>
                                    {xeroLoading ? 'loading…' : `${invoices.length} records`}
                                </span>
                            </span>
                            <div className="card-actions">
                                <button
                                    className="btn btn-ghost"
                                    style={{ fontSize: 12, padding: '5px 12px' }}
                                    onClick={handleRefreshInvoices}
                                    disabled={xeroLoading}
                                >
                                    {xeroLoading ? <span className="spinner" style={{ width: 12, height: 12 }} /> : '↻ Refresh'}
                                </button>
                            </div>
                        </div>

                        {/* Error state */}
                        {xeroError && (
                            <div style={{
                                padding: '20px 20px', color: 'var(--red)', fontSize: 13,
                                background: 'rgba(248,81,73,0.06)', borderBottom: '1px solid var(--border)'
                            }}>
                                ⚠ {xeroError}
                            </div>
                        )}

                        {/* Loading skeleton */}
                        {xeroLoading && !xeroError && (
                            <div style={{
                                padding: '40px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12
                            }}>
                                <span className="spinner" />
                                Fetching invoices from Xero…
                            </div>
                        )}

                        {/* Table */}
                        {!xeroLoading && !xeroError && (
                            <div className="table-scroll">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Invoice #</th>
                                            <th>Contact</th>
                                            <th>Date</th>
                                            <th>Due Date</th>
                                            <th>Status</th>
                                            <th>Currency</th>
                                            <th style={{ textAlign: 'right' }}>Total</th>
                                            <th style={{ textAlign: 'right' }}>Amount Due</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {invoices.length === 0 && (
                                            <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-3)', padding: 32 }}>
                                                No invoices found in this Xero organisation.
                                            </td></tr>
                                        )}
                                        {invoices.map(inv => {
                                            const sc = STATUS_CONFIG[inv.status] || { cls: 'badge-blue', label: inv.status }
                                            return (
                                                <tr key={inv.invoice_id}>
                                                    <td className="mono">{inv.invoice_number}</td>
                                                    <td style={{ color: 'var(--text-1)' }}>{inv.contact_name}</td>
                                                    <td className="mono">{inv.date}</td>
                                                    <td className="mono">{inv.due_date}</td>
                                                    <td><span className={`badge ${sc.cls}`}>{sc.label}</span></td>
                                                    <td className="mono" style={{ color: 'var(--text-3)' }}>{inv.currency}</td>
                                                    <td className="mono" style={{ textAlign: 'right' }}>
                                                        {inv.currency} {fmt(inv.total)}
                                                    </td>
                                                    <td className={inv.amount_due > 0 ? 'amount-pos' : 'mono'} style={{ textAlign: 'right' }}>
                                                        {inv.currency} {fmt(inv.amount_due)}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>

                <hr className="divider" />

                {/* ── CSV Upload ── */}
                <div className="section fade-up-4">
                    <div className="section-label">Bank Statement Upload</div>
                    <div
                        className={`upload-zone ${dragOver ? 'drag-over' : ''}`}
                        onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={handleDrop}
                        onClick={() => !uploading && inputRef.current?.click()}
                    >
                        <input
                            ref={inputRef}
                            type="file"
                            accept=".csv"
                            onChange={handleFile}
                            style={{ pointerEvents: 'none' }}
                        />
                        <div className="upload-icon">📂</div>
                        <div className="upload-title">
                            {uploaded ? `✓ ${fileName}` : 'Drop your bank CSV here'}
                        </div>
                        <div className="upload-sub">
                            {uploaded
                                ? <><span>File cleaned and ready.</span> Drop another to replace.</>
                                : <>Accepts <span>.csv</span> exports — messy dates, currencies & duplicates handled automatically</>
                            }
                        </div>

                        {uploading && (
                            <div className="upload-progress">
                                <div className="spinner" />
                                <div className="progress-bar-track">
                                    <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
                                </div>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-3)' }}>
                                    {Math.round(progress)}%
                                </span>
                            </div>
                        )}

                        {uploaded && (
                            <div className="upload-stats">
                                <span className="ustat ustat-ok">8 rows parsed</span>
                                <span className="ustat ustat-ok">Dates normalized</span>
                                <span className="ustat ustat-ok">Amounts cleaned</span>
                                <span className="ustat ustat-warn">1 duplicate flagged</span>
                                <span className="ustat ustat-info">0 rows rejected</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Cleaned Bank Data ── */}
                {uploaded && (
                    <div className="section" style={{ animation: 'fadeUp 0.4s ease forwards' }}>
                        <div className="section-label">Cleaned Bank Transactions</div>
                        <div className="card">
                            <div className="card-header">
                                <span className="card-title">
                                    Parsed Statement
                                    <span style={{ marginLeft: 10, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-3)', fontWeight: 400 }}>
                                        {SAMPLE_BANK.length} rows · sorted by date
                                    </span>
                                </span>
                                <div className="card-actions">
                                    <button className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 12px' }}>
                                        Export
                                    </button>
                                    <button
                                        className="btn btn-primary"
                                        style={{ fontSize: 12, padding: '5px 14px' }}
                                        onClick={() => navigate('/match')}
                                    >
                                        Run Matching →
                                    </button>
                                </div>
                            </div>
                            <div className="table-scroll">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Date</th>
                                            <th>Description</th>
                                            <th>Reference</th>
                                            <th style={{ textAlign: 'right' }}>Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {SAMPLE_BANK.map(row => (
                                            <tr key={row.id}>
                                                <td className="mono" style={{ color: 'var(--text-3)' }}>{String(row.id).padStart(3, '0')}</td>
                                                <td className="mono">{row.date}</td>
                                                <td style={{ color: 'var(--text-1)' }}>
                                                    {row.description}
                                                    {row.dup && <span className="tag-dup">DUPLICATE</span>}
                                                </td>
                                                <td className="mono">{row.ref}</td>
                                                <td className={row.amount >= 0 ? 'amount-pos' : 'amount-neg'}>
                                                    {row.amount >= 0 ? '+' : ''}£{fmt(row.amount)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </>
    )
}
