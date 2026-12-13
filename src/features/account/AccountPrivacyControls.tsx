import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { authRequest, formatUserError } from '../auth/api'

type ClosureRequest = {
  id: string
  status: 'pending' | 'withdrawn' | 'confirmed' | 'under_review' | 'completed'
  requested_at: string
  confirmed_at: string | null
  reviewed_at: string | null
}

export default function AccountPrivacyControls({ onClosureConfirmed }: { onClosureConfirmed: (requestId: string) => void }) {
  const [request, setRequest] = useState<ClosureRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [closurePassword, setClosurePassword] = useState('')

  useEffect(() => {
    let active = true
    void authRequest<{ request: ClosureRequest | null }>('/api/v1/account/closure-request')
      .then((result) => { if (active) setRequest(result.request) })
      .catch((loadError) => { if (active) setError(formatUserError(loadError, 'Could not load account request status.')) })
    return () => { active = false }
  }, [])

  const exportData = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await authRequest<Record<string, unknown>>('/api/v1/account/export')
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'boardly-account-export.json'
      anchor.click()
      URL.revokeObjectURL(url)
      setNotice('Your account export was downloaded. The export lists data categories that are not included.')
    } catch (exportError) {
      setError(formatUserError(exportError, 'Could not export account data.'))
    } finally {
      setBusy(false)
    }
  }

  const submitClosureRequest = async (cancel = false) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await authRequest<{ request: ClosureRequest }>(
        cancel ? '/api/v1/account/closure-request/cancel' : '/api/v1/account/closure-request',
        { method: 'POST', ...(cancel ? {} : { body: '{}' }) },
      )
      setRequest(result.request)
      setNotice(cancel
        ? 'Your account closure request was withdrawn.'
        : 'Your request is pending review. Your account and records have not been deleted or changed.')
    } catch (actionError) {
      setError(formatUserError(actionError, 'Could not update the account closure request.'))
    } finally {
      setBusy(false)
    }
  }

  const confirmClosure = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await authRequest<{ request: ClosureRequest }>('/api/v1/account/closure-request/confirm', {
        method: 'POST',
        body: JSON.stringify({ password: closurePassword }),
      })
      onClosureConfirmed(result.request.id)
    } catch (confirmationError) {
      setError(formatUserError(confirmationError, 'Could not confirm account closure.'))
      setClosurePassword('')
      setBusy(false)
    }
  }

  return <section className="panel account-privacy-controls" aria-labelledby="account-privacy-heading">
    <div className="panel-heading"><div><h2 id="account-privacy-heading">Account and privacy</h2><p>Export the account data currently available to you or request account closure review.</p></div></div>
    {error && <p className="connected-owner-alert" role="alert">{error}</p>}
    {notice && <p className="storage-notice" role="status">{notice}</p>}
    <div className="connected-owner-setting-row"><div><strong>Download account data</strong><p>Includes account identity, owner profile metadata, and renter stay requests submitted from this account. The file describes excluded records.</p></div><button className="button button-secondary" type="button" disabled={busy} onClick={() => void exportData()}>Download JSON</button></div>
    <div className="connected-owner-setting-row"><div><strong>Account closure</strong><p>{request?.status === 'pending' ? 'Your request is reversible. Your account remains active until you confirm closure.' : request?.status === 'withdrawn' ? 'Your previous request was withdrawn. You can request closure again.' : 'Request closure review. No account or linked records are removed at this stage.'}</p></div>{request?.status === 'pending' ? <><button className="button button-secondary" type="button" disabled={busy} onClick={() => void submitClosureRequest(true)}>Withdraw request</button><button className="button button-primary" type="button" disabled={busy} onClick={() => setConfirming((value) => !value)}>Continue to confirmation</button></> : <button className="button button-secondary" type="button" disabled={busy} onClick={() => void submitClosureRequest()}>Request review</button>}</div>
    {confirming && request?.status === 'pending' && <form className="account-closure-confirmation" onSubmit={(event) => void confirmClosure(event)}>
      <h3>Confirm account closure</h3>
      <p>Confirmation immediately disables sign-in and signs you out. A privacy reviewer will review the request. This step does not delete or anonymize your records.</p>
      <label>Password<input type="password" autoComplete="current-password" required value={closurePassword} onChange={(event) => setClosurePassword(event.target.value)} /></label>
      <label className="account-closure-acknowledgment"><input type="checkbox" required /> I understand I will lose access while my records are reviewed.</label>
      <button className="button button-primary" type="submit" disabled={busy || !closurePassword}>{busy ? 'Confirming…' : 'Confirm and sign out'}</button>
    </form>}
    <p className="auth-demo-disclaimer">Confirmed requests disable account access. Linked property, tenant, financial, and verification records remain unchanged during this review phase.</p>
  </section>
}
