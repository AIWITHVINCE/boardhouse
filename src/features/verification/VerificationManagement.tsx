import { useEffect, useState } from 'react'
import { formatUserError } from '../auth/api'
import { getMyVerification, submitVerification, uploadVerificationDocument } from './api'
import type { VerificationCase, VerificationDocumentType } from './api'

const labels: Record<VerificationDocumentType, string> = {
  national_id: 'National ID',
  business_permit: 'Business permit',
}

export default function VerificationManagement() {
  const [verification, setVerification] = useState<VerificationCase | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = () => {
    void getMyVerification().then(setVerification).catch((reason: unknown) => setError(formatUserError(reason, 'Could not load your verification status. Please try again.')))
  }

  useEffect(() => { refresh() }, [])

  const upload = async (type: VerificationDocumentType, file: File) => {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await uploadVerificationDocument(type, file)
      setMessage(`${labels[type]} uploaded.`)
      refresh()
    } catch (reason) {
      setError(formatUserError(reason, 'Could not upload the document. Please check the file and try again.'))
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await submitVerification()
      setMessage('Verification submitted for staff review.')
      refresh()
    } catch (reason) {
      setError(formatUserError(reason, 'Could not submit your verification. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const documents = new Map(verification?.documents.map((document) => [document.document_type, document]) ?? [])
  const statusSummary = verification?.status ?? 'Loading…'
  const canSubmit = documents.has('national_id') && documents.has('business_permit') && verification?.status !== 'verified'

  return <section aria-labelledby="verification-title" style={{ margin: '1.5rem 0', padding: '1.25rem', border: '1px solid #dbe5ef', borderRadius: '.75rem' }}>
    <h2 id="verification-title" style={{ marginTop: 0 }}>Owner verification</h2>
    <p>Status: <strong>{statusSummary}</strong></p>
    {verification?.reviewer_note && <p className="owner-error-copy" role="alert" style={{ fontWeight: 600 }}>Review feedback: {verification.reviewer_note}</p>}
    {verification?.status === 'needs_more_information' && <p>Upload the missing or corrected documents, then submit again for another review.</p>}
    {verification?.status === 'rejected' && <p>Your documents were not approved. Upload replacement documents and resubmit for review.</p>}
    {verification?.status === 'suspended' && <p>This account is suspended. Please contact Boardly staff for the next steps.</p>}
    <p>Submit a National ID and business permit to request staff review. Verification is required for public owner features; private workspace access remains available.</p>
    {(['national_id', 'business_permit'] as VerificationDocumentType[]).map((type) => {
      const document = documents.get(type)
      return <div key={type} style={{ margin: '.75rem 0' }}>
        <strong>{labels[type]}</strong>
        <div className="owner-muted-copy" style={{ fontSize: '.92rem', marginTop: '.2rem' }}>
          {document ? `Uploaded: ${document.filename} (${document.status})` : 'Not uploaded'}
        </div>
        {document && <div className="owner-muted-copy" style={{ fontSize: '.83rem' }}>Stored {new Date(document.uploaded_at).toLocaleString('en-PH')}</div>}
        <label style={{ display: 'block', marginTop: '.4rem' }}>
          <span className="sr-only">Upload {labels[type]}</span>
          <input type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy || verification?.status === 'verified'} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(type, file); event.currentTarget.value = '' }} />
        </label>
      </div>
    })}
    <button type="button" className="button button-primary" disabled={busy || !canSubmit} onClick={() => void submit()}>Submit for review</button>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
