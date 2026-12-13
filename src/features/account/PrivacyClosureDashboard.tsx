import { useEffect, useState } from 'react'
import { authRequest, formatUserError, logoutSession } from '../auth/api'

type ClosureCase = {
  id: string
  status: 'confirmed' | 'under_review'
  email: string | null
  requested_at: string
  confirmed_at: string | null
  reviewed_at: string | null
}

type Props = { onLogout: () => void }

export default function PrivacyClosureDashboard({ onLogout }: Props) {
  const [items, setItems] = useState<ClosureCase[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const refresh = async () => {
    setError('')
    try {
      const result = await authRequest<{ items: ClosureCase[] }>('/api/v1/account/reviewer/closure-requests')
      setItems(result.items)
    } catch (reason) {
      setError(formatUserError(reason, 'Could not load closure requests.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [])

  const startReview = async (requestId: string) => {
    setBusy(requestId)
    setError('')
    try {
      await authRequest(`/api/v1/account/reviewer/closure-requests/${requestId}/start`, { method: 'POST', body: '{}' })
      await refresh()
    } catch (reason) {
      setError(formatUserError(reason, 'Could not start this review.'))
    } finally {
      setBusy(null)
    }
  }

  const logout = async () => {
    setBusy('logout')
    setError('')
    try {
      await logoutSession()
      onLogout()
    } catch (reason) {
      setError(formatUserError(reason, 'Could not sign out.'))
    } finally {
      setBusy(null)
    }
  }

  return <main style={{ maxWidth: 1000, margin: '0 auto', padding: '2rem 1.5rem' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
      <div><span className="eyebrow">PRIVACY OPERATIONS</span><h1>Account closure review</h1><p>Confirmed requests awaiting initial review.</p></div>
      <div><button className="button button-secondary" type="button" onClick={() => void refresh()}>Refresh</button>{' '}<button className="button button-secondary" type="button" disabled={busy === 'logout'} onClick={() => void logout()}>{busy === 'logout' ? 'Signing out…' : 'Log out'}</button></div>
    </header>
    <p>Starting a review records who began it. This first phase does not delete or anonymize account or linked records.</p>
    {error && <p className="connected-owner-alert" role="alert">{error}</p>}
    {loading ? <p>Loading requests…</p> : !items.length ? <p>No confirmed closure requests are awaiting review.</p> : items.map((item) => <article key={item.id} className="panel" style={{ margin: '1rem 0', padding: '1rem' }}>
      <h2>Request {item.id}</h2>
      <p>Account: <strong>{item.email ?? 'Unavailable'}</strong></p>
      <p>Status: <strong>{item.status === 'confirmed' ? 'Confirmed' : 'Under review'}</strong></p>
      <p>Requested {new Date(item.requested_at).toLocaleString()} · Confirmed {item.confirmed_at ? new Date(item.confirmed_at).toLocaleString() : '—'}</p>
      {item.status === 'confirmed' && <button className="button button-primary" type="button" disabled={busy === item.id} onClick={() => void startReview(item.id)}>{busy === item.id ? 'Starting…' : 'Start review'}</button>}
    </article>)}
  </main>
}
