import { useEffect, useState } from 'react'
import { decideReviewCase, listReviewCases } from './api'
import type { VerificationCase, VerificationDecision } from './api'
import { formatUserError, getFrontendMode, logoutSession } from '../auth/api'
import boardlyLogo from '../../assets/boardly-logo.png'

type Props = { onLogout: () => void }

export default function ReviewerDashboard({ onLogout }: Props) {
  const [cases, setCases] = useState<VerificationCase[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  const refresh = () => void listReviewCases().then((result) => setCases(result.items)).catch((reason: unknown) => setError(formatUserError(reason, 'Could not load review cases. Please try again.')))
  const frontendMode = getFrontendMode()
  const apiOrigin = frontendMode.kind === 'connected' ? frontendMode.apiOrigin : ''
  useEffect(() => { refresh() }, [])

  const decide = async (caseId: string, decision: VerificationDecision) => {
    const reason = window.prompt('Enter the review reason:')?.trim()
    if (!reason) return
    setBusy(caseId)
    setError('')
    try {
      await decideReviewCase(caseId, decision, reason)
      refresh()
    } catch (reasonValue) {
      setError(formatUserError(reasonValue, 'Could not save the review decision. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const logout = async () => {
    setError('')
    setLoggingOut(true)
    try {
      await logoutSession()
      onLogout()
    } catch (reason) {
      setError(formatUserError(reason, 'Could not sign out. Please try again.'))
    } finally {
      setLoggingOut(false)
    }
  }

  return <main className="verification-reviewer-shell">
    <div className="verification-reviewer-content">
      <header className="verification-reviewer-header">
        <div className="verification-reviewer-brand"><img src={boardlyLogo} alt="Boardly" /><span>SECURE REVIEW WORKSPACE</span></div>
        <div className="verification-reviewer-heading">
          <span className="reviewer-emoji" aria-hidden="true">🛡️</span>
          <div><h1>Verification review</h1><p>Review owner identity and business documents.</p></div>
        </div>
        <div className="verification-reviewer-header-actions"><span className="reviewer-case-count"><span className="reviewer-emoji" aria-hidden="true">📋</span>{cases.length} {cases.length === 1 ? 'case' : 'cases'}</span><button className="reviewer-logout" type="button" disabled={loggingOut} onClick={() => void logout()}>{loggingOut ? 'Signing out…' : 'Log out'}</button></div>
      </header>
      {error && <p className="reviewer-error" role="alert"><span className="reviewer-emoji" aria-hidden="true">⚠️</span>{error}</p>}
      {!cases.length && !error && <section className="reviewer-empty-state"><span className="reviewer-empty-icon reviewer-emoji" aria-hidden="true">✨</span><h2>You’re all caught up</h2><p>No verification cases are waiting for review.</p></section>}
      <div className="verification-reviewer-cases">
        {cases.map((item) => <article className="verification-reviewer-case" key={item.id}>
          <div className="reviewer-case-heading"><div><span className="reviewer-case-kicker">OWNER APPLICATION</span><h2>Case {item.id}</h2></div><span className={`reviewer-status reviewer-status-${item.status.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}><i />{item.status.replace(/_/g, ' ')}</span></div>
          <div className="reviewer-documents-heading"><span className="reviewer-emoji" aria-hidden="true">📄</span><h3>Submitted documents</h3></div>
          <ul className="reviewer-document-list">{item.documents.map((document) => <li key={document.id}>
            <span className="reviewer-document-icon reviewer-emoji" aria-hidden="true">{document.document_type === 'national_id' ? '🪪' : '🏢'}</span>
            <span className="reviewer-document-copy"><strong>{document.document_type === 'national_id' ? 'National ID' : 'Business permit'}</strong><small>{document.filename} · {document.status}</small></span>
            <a href={`${apiOrigin}/api/v1/verification/reviewer/cases/${item.id}/documents/${document.id}`} target="_blank" rel="noreferrer">Open securely <span aria-hidden="true">↗</span></a>
          </li>)}</ul>
          <div className="reviewer-case-actions" aria-label={`Review actions for case ${item.id}`}>
            <button className="reviewer-action reviewer-action-approve" type="button" disabled={busy === item.id} onClick={() => void decide(item.id, 'approved')}>{busy === item.id ? 'Saving…' : 'Approve'}</button>
            <button className="reviewer-action reviewer-action-more" type="button" disabled={busy === item.id} onClick={() => void decide(item.id, 'needs_more_information')}>Request more information</button>
            <button className="reviewer-action reviewer-action-reject" type="button" disabled={busy === item.id} onClick={() => void decide(item.id, 'rejected')}>Reject</button>
            <button className="reviewer-action reviewer-action-suspend" type="button" disabled={busy === item.id} onClick={() => void decide(item.id, 'suspended')}>Suspend</button>
          </div>
        </article>)}
      </div>
    </div>
  </main>
}
