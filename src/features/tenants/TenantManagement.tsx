import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatUserError } from '../auth/api'
import type { FormEvent } from 'react'
import {
  anonymizeTenant,
  createTenant,
  deleteTenant,
  endRoomAssignment,
  listAssignments,
  listOwnerProperties,
  listTenants,
  startRoomAssignment,
  tenantAction,
  transferRoomAssignment,
  updateAssignmentPresence,
  updateTenant,
  type PropertyOption,
  type RoomAssignmentRecord,
  type TenantRecord,
} from './api'

const today = new Date().toISOString().slice(0, 10)

export default function TenantManagement() {
  const [tenants, setTenants] = useState<TenantRecord[]>([])
  const [properties, setProperties] = useState<PropertyOption[]>([])
  const [assignments, setAssignments] = useState<RoomAssignmentRecord[]>([])
  const [tenantName, setTenantName] = useState('')
  const [tenantPhone, setTenantPhone] = useState('')
  const [noticeCommunicated, setNoticeCommunicated] = useState(false)
  const [selectedTenant, setSelectedTenant] = useState('')
  const [selectedRoom, setSelectedRoom] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [agreedRent, setAgreedRent] = useState('')
  const [transferRooms, setTransferRooms] = useState<Record<string, string>>({})
  const [presenceDrafts, setPresenceDrafts] = useState<Record<string, RoomAssignmentRecord['presence_status']>>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null)
  const [tenantEditName, setTenantEditName] = useState('')
  const [tenantEditPhone, setTenantEditPhone] = useState('')

  const load = useCallback(async () => {
    try {
      const [tenantResult, propertyResult, assignmentResult] = await Promise.all([
        listTenants(true),
        listOwnerProperties(),
        listAssignments(),
      ])
      setTenants(tenantResult.items)
      setProperties(propertyResult.items)
      setAssignments(assignmentResult.items)
      setPresenceDrafts(Object.fromEntries(assignmentResult.items.map((item) => [item.id, item.presence_status])))
      setSelectedTenant((current) => current || tenantResult.items.find((tenant) => !tenant.archived_at)?.id || '')
      setSelectedRoom((current) => current || propertyResult.items.flatMap((property) => property.rooms)[0]?.id || '')
    } catch (loadError) {
      setError(formatUserError(loadError, 'Could not load your records. Please try again.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const rooms = useMemo(
    () => properties.flatMap((property) => property.rooms.map((room) => ({ ...room, propertyName: property.name }))),
    [properties],
  )
  const assignableTenants = tenants.filter((tenant) => !tenant.archived_at && !tenant.anonymized_at)
  const assignableRooms = rooms.filter((room) => room.status !== 'occupied' && room.status !== 'maintenance')

  const runAction = async (action: () => Promise<unknown>, successMessage: string) => {
    setMessage('')
    setError('')
    try {
      await action()
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
      setMessage(successMessage)
      await load()
      return true
    } catch (actionError) {
      setError(formatUserError(actionError, 'Could not complete the action. Please check the information and try again.'))
      return false
    }
  }

  const submitTenant = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await runAction(
      () => createTenant({
        full_name: tenantName,
        phone_number: tenantPhone.trim() || null,
        privacy_notice_communicated: true,
      }),
      'Tenant record saved.',
    )
    setTenantName('')
    setTenantPhone('')
    setNoticeCommunicated(false)
  }

  const submitAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await runAction(
      () => startRoomAssignment(selectedRoom, {
        tenant_id: selectedTenant,
        start_date: startDate,
        agreed_rent: agreedRent,
      }),
      'Room assignment started.',
    )
    setAgreedRent('')
  }

  return <section className="panel tenant-management-panel" aria-labelledby="tenant-management-title" style={{ marginTop: '1.5rem', padding: '1.25rem' }}>
    <div className="finance-header"><div><h2 id="tenant-management-title">Tenants and room assignments</h2><p>Manage tenant records, room assignments, and current presence.</p></div></div>
    {message && <p className="storage-notice" role="status">{message}</p>}
    {error && <p className="owner-error-copy" role="alert">{error}</p>}

    <div style={{ display: 'grid', gap: '1.25rem', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
      <form className="finance-card tenant-form-card" onSubmit={(event) => void submitTenant(event)} style={{ display: 'grid', gap: '.65rem' }}>
        <h3 style={{ margin: 0 }}>Add tenant</h3>
        <label>Full name<input value={tenantName} onChange={(event) => setTenantName(event.target.value)} maxLength={200} required /></label>
        <label>Phone number (optional)<input value={tenantPhone} onChange={(event) => setTenantPhone(event.target.value)} placeholder="+639171234567" inputMode="tel" /></label>
        <label style={{ display: 'flex', gap: '.55rem', alignItems: 'flex-start' }}>
          <input type="checkbox" checked={noticeCommunicated} onChange={(event) => setNoticeCommunicated(event.target.checked)} required />
          <span>I confirm that I communicated the tenant privacy notice.</span>
        </label>
        <button className="button button-primary" type="submit" disabled={!noticeCommunicated || loading}>Save tenant</button>
      </form>

      <form className="finance-card tenant-form-card" onSubmit={(event) => void submitAssignment(event)} style={{ display: 'grid', gap: '.65rem' }}>
        <h3 style={{ margin: 0 }}>Assign a room</h3>
        <label>Tenant<select value={selectedTenant} onChange={(event) => setSelectedTenant(event.target.value)} required>
          <option value="">Select a tenant</option>
          {assignableTenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.full_name}</option>)}
        </select></label>
        <label>Available room<select value={selectedRoom} onChange={(event) => setSelectedRoom(event.target.value)} required>
          <option value="">Select a room</option>
          {assignableRooms.map((room) => <option key={room.id} value={room.id}>{room.propertyName} · Room {room.room_number ?? room.name}</option>)}
        </select></label>
        <label>Start date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} max={today} required /></label>
        <label>Agreed monthly rent<input type="number" min="0.01" step="0.01" value={agreedRent} onChange={(event) => setAgreedRent(event.target.value)} required /></label>
        <button className="button button-secondary" type="submit" disabled={loading || !selectedTenant || !selectedRoom}>Start assignment</button>
      </form>
    </div>

    <div style={{ marginTop: '1.5rem' }}>
      <h3>Tenant records</h3>
      {loading ? <p role="status">Loading owner records…</p> : tenants.length === 0 ? <p>No tenant records yet.</p> : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.75rem' }}>
          {tenants.map((tenant) => {
            const active = assignments.some((assignment) => assignment.tenant_id === tenant.id && assignment.state === 'active')
            const hasAssignmentHistory = assignments.some((assignment) => assignment.tenant_id === tenant.id)
            const saveTenantDetails = async (event: FormEvent<HTMLFormElement>) => {
              event.preventDefault()
              const saved = await runAction(
                () => updateTenant(tenant.id, { full_name: tenantEditName.trim(), phone_number: tenantEditPhone.trim() || null }),
                'Tenant details updated.',
              )
              if (saved) setEditingTenantId(null)
            }
            return <li key={tenant.id} className="owner-record-card tenant-record-card">
              <div className="tenant-record-main"><span className="tenant-record-avatar" aria-hidden="true">{tenant.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}</span><div><strong>{tenant.full_name}</strong><div className="owner-muted-copy">{tenant.phone_number || 'No phone number'} · {active ? 'Currently boarding' : tenant.anonymized_at ? 'Identifiers removed' : tenant.archived_at ? 'Archived' : 'No active room'}{tenant.has_linked_renter_account ? ' · Renter account linked' : ''}</div></div></div>
              <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                {!tenant.anonymized_at && tenant.archived_at === null && <button className="button button-secondary" type="button" onClick={() => { setEditingTenantId(tenant.id); setTenantEditName(tenant.full_name); setTenantEditPhone(tenant.phone_number ?? '') }}>Edit details</button>}
                {!tenant.anonymized_at && !active && tenant.archived_at === null && <button className="button button-secondary" type="button" onClick={() => void runAction(() => tenantAction(tenant.id, 'archive'), 'Tenant archived.')}>Archive</button>}
                {!tenant.anonymized_at && tenant.archived_at !== null && <button className="button button-secondary" type="button" onClick={() => void runAction(() => tenantAction(tenant.id, 'restore'), 'Tenant restored.')}>Restore</button>}
                {!tenant.anonymized_at && !active && <button className="button button-secondary" type="button" onClick={() => {
                  if (window.confirm('Confirm you reviewed applicable retention requirements and no longer need identifiable tenant details?')) {
                    void runAction(() => anonymizeTenant(tenant.id), 'Tenant identifiers removed; linked history was preserved.')
                  }
                }}>Remove identifiers</button>}
                {!hasAssignmentHistory && !tenant.anonymized_at && <button className="button button-danger" type="button" onClick={() => {
                  if (window.confirm(`Permanently delete ${tenant.full_name}? This cannot be undone.`)) {
                    void runAction(() => deleteTenant(tenant.id), 'Tenant record deleted.')
                  }
                }}>Delete</button>}
              </div>
              {editingTenantId === tenant.id && <form className="tenant-edit-form" onSubmit={(event) => void saveTenantDetails(event)}>
                <label>Full name<input value={tenantEditName} onChange={(event) => setTenantEditName(event.target.value)} maxLength={200} required /></label>
                <label>Phone number<input value={tenantEditPhone} onChange={(event) => setTenantEditPhone(event.target.value)} placeholder="+639171234567" inputMode="tel" /></label>
                <div><button className="button button-primary" type="submit" disabled={loading}>Save details</button><button className="button button-secondary" type="button" onClick={() => setEditingTenantId(null)}>Cancel</button></div>
              </form>}
            </li>
          })}
        </ul>
      )}
    </div>

    <div style={{ marginTop: '1.5rem' }}>
      <h3>Room assignments</h3>
      {assignments.length === 0 ? <p>No assignments yet.</p> : <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: '.75rem' }}>
        {assignments.map((assignment) => {
          const destinations = assignableRooms.filter((room) => room.id !== assignment.room_id)
          return <li key={assignment.id} className="owner-record-card" style={{ borderRadius: 10, padding: '.8rem', display: 'flex', gap: '1rem', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div className="tenant-assignment-main"><strong>{assignment.tenant_name}</strong><div className="owner-muted-copy">Room {assignment.room_number ?? assignment.room_name ?? '—'} · {assignment.state === 'active' ? 'Currently assigned' : 'Assignment ended'} · {assignment.start_date}{assignment.end_date ? ` to ${assignment.end_date}` : ''}</div>{assignment.state === 'active' && <div className="presence-editor"><span>Current presence</span><div className="presence-choice-group" role="group" aria-label={`Set presence for ${assignment.tenant_name}`}>
              {([['at_property', 'At boarding house'], ['away', 'Away'], ['at_home', 'At home']] as const).map(([value, label]) => <button className={`presence-choice${(presenceDrafts[assignment.id] ?? assignment.presence_status) === value ? ' selected' : ''}`} type="button" key={value} aria-pressed={(presenceDrafts[assignment.id] ?? assignment.presence_status) === value} onClick={() => setPresenceDrafts((current) => ({ ...current, [assignment.id]: value }))}>{label}</button>)}
            </div>{presenceDrafts[assignment.id] !== assignment.presence_status && <button className="button button-primary presence-save-button" type="button" disabled={loading} onClick={() => void runAction(() => updateAssignmentPresence(assignment.id, presenceDrafts[assignment.id] ?? 'unknown'), 'Tenant presence updated.')}>Save presence</button>}</div>}</div>
            {assignment.state === 'active' && <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="button button-secondary" type="button" onClick={() => void runAction(() => endRoomAssignment(assignment.id, today), 'Assignment ended.')}>End today</button>
              {destinations.length > 0 && <>
                <select aria-label={`Transfer ${assignment.tenant_name} to room`} value={transferRooms[assignment.id] ?? ''} onChange={(event) => setTransferRooms((current) => ({ ...current, [assignment.id]: event.target.value }))}>
                  <option value="">Transfer to…</option>
                  {destinations.map((room) => <option key={room.id} value={room.id}>{room.propertyName} · {room.name}</option>)}
                </select>
                <button className="button button-secondary" type="button" disabled={!transferRooms[assignment.id]} onClick={() => {
                  const destination = rooms.find((room) => room.id === transferRooms[assignment.id])
                  if (destination) void runAction(() => transferRoomAssignment(assignment.id, {
                    new_room_id: destination.id,
                    effective_date: today,
                    agreed_rent: String(destination.rent_amount),
                  }), 'Room assignment transferred.')
                }}>Transfer today</button>
              </>}
            </div>}
          </li>
        })}
      </ul>}
    </div>
  </section>
}
