const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'include',
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Unknown error' }))
    throw new Error(err.detail || `Request failed: ${res.status}`)
  }
  return res.json()
}

// ── Xero ────────────────────────────────────────────────────────────────────
// Ask the backend for the Xero login URL then redirect the browser there.
export async function redirectToXero() {
  const { url } = await request('/auth/xero/url')
  window.location.href = url
}

export const getXeroStatus  = () => request('/auth/xero/status')
export const disconnectXero = () => request('/auth/xero/disconnect', { method: 'POST' })

// ── Xero Data ─────────────────────────────────────────────────────────────────
// Returns { count, invoices: [{invoice_id, invoice_number, contact_name,
//           date, due_date, status, amount_due, total, currency, reference}] }
export const fetchInvoices     = () => request('/xero/invoices')
// Returns { name, legal_name, country, currency, financial_year_end }
export const fetchOrganisation = () => request('/xero/organisation')

// ── CSV Upload ───────────────────────────────────────────────────────────────
export async function uploadCSV(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE_URL}/csv/upload`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Upload failed' }))
    throw new Error(err.detail || 'Upload failed')
  }
  return res.json()
}

export const getUploads      = () => request('/csv/uploads')
export const getUploadDetail = (id) => request(`/csv/uploads/${id}`)

// ── Matching ─────────────────────────────────────────────────────────────────
export const runMatching        = (uploadId) => request(`/match/run/${uploadId}`, { method: 'POST' })
export const getMatchResults    = (uploadId) => request(`/match/results/${uploadId}`)
export const approveMatch       = (matchId)  => request(`/match/${matchId}/approve`, { method: 'POST' })
export const rejectMatch        = (matchId)  => request(`/match/${matchId}/reject`,  { method: 'POST' })
export const createManualMatch  = (bankId, xeroId) =>
  request('/match/manual', { method: 'POST', body: JSON.stringify({ bank_id: bankId, xero_id: xeroId }) })

// ── Report ────────────────────────────────────────────────────────────────────
export async function downloadReport(uploadId) {
  const res = await fetch(`${BASE_URL}/report/${uploadId}`, { credentials: 'include' })
  if (!res.ok) throw new Error('Failed to generate report')
  const blob = await res.blob()
  const url  = window.URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = `reconciliation_report_${uploadId}.xlsx`
  a.click()
  window.URL.revokeObjectURL(url)
}
