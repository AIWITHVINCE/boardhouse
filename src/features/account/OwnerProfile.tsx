import { useEffect, useState } from 'react'
import { authRequest, formatUserError } from '../auth/api'

type OwnerProfileRecord = {
  phone_number: string | null
  phone_public: boolean
  verification_status: string
}

const verificationLabels: Record<string, string> = {
  unverified: 'Not verified',
  documents_submitted: 'Documents submitted',
  under_review: 'Under review',
  needs_more_information: 'More information needed',
  verified: 'Verified',
  rejected: 'Not verified',
  suspended: 'Suspended',
}

const verificationStyles: Record<string, string> = {
  verified: 'is-verified',
  documents_submitted: 'is-pending',
  under_review: 'is-pending',
  needs_more_information: 'is-attention',
  rejected: 'is-attention',
  suspended: 'is-attention',
  unverified: 'is-neutral',
}

export default function OwnerProfile({ email }: { email: string }) {
  const [profile, setProfile] = useState<OwnerProfileRecord | null>(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void authRequest<OwnerProfileRecord>('/api/v1/owner/profile')
      .then((record) => {
        if (!active) return
        setProfile(record)
        setPhoneNumber(record.phone_number ?? '')
      })
      .catch((reason: unknown) => {
        if (active) setError(formatUserError(reason, 'Could not load your profile. Please try again.'))
      })
    return () => { active = false }
  }, [])

  const savePhone = async () => {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const updated = await authRequest<OwnerProfileRecord>('/api/v1/owner/profile', {
        method: 'PATCH',
        body: JSON.stringify({ phone_number: phoneNumber.trim() || null }),
      })
      setProfile(updated)
      setPhoneNumber(updated.phone_number ?? '')
      setMessage('Phone number saved.')
    } catch (reason) {
      setError(formatUserError(reason, 'Could not save your phone number. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  const initials = email.split('@')[0].split(/[._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'O'
  const verificationLabel = profile ? verificationLabels[profile.verification_status] ?? 'Status unavailable' : ''
  const verificationClass = profile ? verificationStyles[profile.verification_status] ?? 'is-neutral' : 'is-neutral'

  return <section className="panel connected-owner-profile" aria-labelledby="owner-profile-title">
    <header className="owner-profile-hero">
      <div className="owner-profile-avatar" aria-hidden="true">{initials}</div>
      <div className="owner-profile-hero-copy">
        <span className="eyebrow">ACCOUNT DETAILS</span>
        <h1 id="owner-profile-title">Your owner profile</h1>
        <p>Manage the details connected to your owner account.</p>
      </div>
      {profile && <span className={`owner-profile-status ${verificationClass}`}><span aria-hidden="true" />{verificationLabel}</span>}
    </header>
    {error && <p role="alert" className="connected-owner-alert owner-profile-feedback">{error}</p>}
    {message && <p role="status" className="storage-notice owner-profile-feedback">{message}</p>}
    {!profile && !error && <div className="owner-profile-loading" role="status"><span className="owner-profile-spinner" aria-hidden="true" />Loading your profile...</div>}
    {profile && <div className="owner-profile-content">
      <section className="owner-profile-card" aria-labelledby="owner-profile-account-heading">
        <div className="owner-profile-card-heading"><span className="owner-profile-card-icon" aria-hidden="true">@</span><div><h2 id="owner-profile-account-heading">Account information</h2><p>Your sign-in and verification details.</p></div></div>
        <dl className="owner-profile-info-list">
          <div><dt>Email address</dt><dd>{email}</dd></div>
          <div><dt>Verification</dt><dd><span className={`owner-profile-status owner-profile-inline-status ${verificationClass}`}><span aria-hidden="true" />{verificationLabel}</span></dd></div>
        </dl>
      </section>
      <section className="owner-profile-card owner-profile-contact-card" aria-labelledby="owner-profile-contact-heading">
        <div className="owner-profile-card-heading"><span className="owner-profile-card-icon phone-icon" aria-hidden="true">TEL</span><div><h2 id="owner-profile-contact-heading">Contact number</h2><p>Keep your owner contact information current.</p></div></div>
        <form className="connected-owner-profile-phone" onSubmit={(event) => { event.preventDefault(); void savePhone() }}>
          <label htmlFor="owner-profile-phone">Phone number</label>
          <input id="owner-profile-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+639171234567" pattern="\+[1-9][0-9]{1,14}" title="Use an international phone number, such as +639171234567." value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} maxLength={16} required />
          <small>Use international format, for example +639171234567.</small>
          <button className="button button-primary" type="submit" disabled={saving || phoneNumber.trim() === (profile.phone_number ?? '')}>{saving ? 'Saving...' : 'Save changes'}</button>
        </form>
      </section>
    </div>}
  </section>
}
