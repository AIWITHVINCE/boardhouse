import { type ChangeEvent, type FormEvent, useEffect, useMemo, useState } from 'react'
import { authRequest, formatUserError } from '../auth/api'

type PropertyRecord = {
  id: string
  name: string
  address_line1: string
  barangay: string
  city: string
  province: string
  postal_code: string
  description: string
  image_url: string | null
  status: string
  amenities: string[]
  rooms: RoomRecord[]
  created_at: string
  updated_at: string
}

type RoomRecord = {
  id: string
  property_id: string
  name: string
  room_number: string | null
  bed_count: number | null
  room_type: string
  room_style: string
  bathroom_access: string
  rent_amount: number
  availability_status: string
  status: string
  amenities: string[]
  image_url: string | null
  created_at: string
  updated_at: string
}

type PropertyFormState = {
  name: string
  address_line1: string
  barangay: string
  city: string
  province: string
  postal_code: string
  description: string
  status: string
  amenities: string[]
}

type RoomFormState = {
  property_id: string
  name: string
  room_number: string
  bed_count: string
  room_style: string
  bathroom_access: string
  rent_amount: string
  status: string
  amenities: string[]
}

type RoomEditFormState = {
  name: string
  room_number: string
  bed_count: string
  room_style: string
  bathroom_access: string
  rent_amount: string
  status: string
  amenities: string[]
}

const propertyAmenityOptions = [
  { key: 'cctv', label: 'CCTV' }, { key: 'wifi', label: 'Free Wi-Fi' },
  { key: 'laundry_area', label: 'Laundry area' }, { key: 'kitchen_access', label: 'Kitchen access' },
  { key: 'parking', label: 'Parking' }, { key: 'study_area', label: 'Study area' },
  { key: 'water_24_7', label: '24/7 water' }, { key: 'generator', label: 'Generator' },
]
const roomAmenityOptions = [
  { key: 'wifi', label: 'Free Wi-Fi' }, { key: 'air_conditioning', label: 'Air conditioning' },
  { key: 'private_bathroom', label: 'Private bathroom' }, { key: 'study_desk', label: 'Study desk' },
  { key: 'wardrobe', label: 'Wardrobe' }, { key: 'window', label: 'Window' },
]
const propertyAmenityLabels = Object.fromEntries(propertyAmenityOptions.map(({ key, label }) => [key, label]))
const roomAmenityLabels = Object.fromEntries(roomAmenityOptions.map(({ key, label }) => [key, label]))

function AmenityChoices({
  legend,
  options,
  selected,
  onChange,
}: {
  legend: string
  options: { key: string; label: string }[]
  selected: string[]
  onChange: (next: string[]) => void
}) {
  return (
    <fieldset style={{ border: '1px solid #cbd5e1', borderRadius: 8, display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.8rem' }}>
      <legend>{legend} (optional)</legend>
      {options.map(({ key, label }) => (
        <label key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <input
            type="checkbox"
            aria-label={label}
            checked={selected.includes(key)}
            onChange={(event) => onChange(event.target.checked
              ? [...selected, key]
              : selected.filter((amenity) => amenity !== key))}
          />
          {label}
        </label>
      ))}
    </fieldset>
  )
}

function ImagePicker({
  id,
  label,
  image,
  currentImageUrl,
  required = false,
  onChange,
}: {
  id: string
  label: string
  image: File | null
  currentImageUrl?: string | null
  required?: boolean
  onChange: (image: File | null) => void
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!image) {
      setPreviewUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(image)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [image])

  const imageUrl = previewUrl ?? currentImageUrl
  const imageDescription = label.toLowerCase().includes('property')
    ? 'Choose a photo that shows this property clearly.'
    : 'Choose an image that shows this room clearly.'
  return (
    <div className="owner-image-picker">
      <label className="owner-image-picker-title" htmlFor={id}>{label} <span>{required ? 'Required' : 'Optional'}</span></label>
      <label className={`owner-image-picker-dropzone${imageUrl ? ' has-image' : ''}`} htmlFor={id}>
        {imageUrl
          ? <img className="owner-image-preview" src={imageUrl} alt={`${label} preview`} />
          : <span className="owner-image-picker-icon" aria-hidden="true">＋</span>}
        <span className="owner-image-picker-copy"><strong>{image ? 'Photo ready to upload' : imageUrl ? 'Current photo' : label.toLowerCase().includes('property') ? 'Upload a property photo' : 'Upload a photo for this room'}</strong><small>{imageUrl ? 'Choose another image to replace this one.' : imageDescription}</small></span>
        <span className="owner-image-picker-button">{imageUrl ? 'Change photo' : 'Browse photos'}</span>
        <input
          id={id}
          className="owner-image-picker-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-required={required && !currentImageUrl}
          onChange={(event) => { const selected = event.currentTarget.files?.[0] ?? null; onChange(selected); event.currentTarget.value = '' }}
        />
      </label>
      <small>JPEG, PNG, or WebP · up to 5 MB. {imageDescription} Avoid including people or sensitive documents.</small>
    </div>
  )
}

function imageUploadBody(payload: object, image?: File | null) {
  const body = new FormData()
  body.set('payload', JSON.stringify(payload))
  if (image) body.set('image', image)
  return body
}

const initialPropertyForm: PropertyFormState = {
  name: '',
  address_line1: '',
  barangay: '',
  city: '',
  province: '',
  postal_code: '',
  description: '',
  status: 'draft',
  amenities: [],
}

const initialRoomForm: RoomFormState = {
  property_id: '',
  name: '',
  room_number: '',
  bed_count: '1',
  room_style: 'standard',
  bathroom_access: 'shared',
  rent_amount: '',
  status: 'available',
  amenities: [],
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  return authRequest<T>(path, options)
}

export default function OwnerPropertySetup() {
  const [properties, setProperties] = useState<PropertyRecord[]>([])
  const [propertyForm, setPropertyForm] = useState<PropertyFormState>(initialPropertyForm)
  const [roomForm, setRoomForm] = useState<RoomFormState>(initialRoomForm)
  const [propertyImage, setPropertyImage] = useState<File | null>(null)
  const [roomImage, setRoomImage] = useState<File | null>(null)
  const [propertyMessage, setPropertyMessage] = useState('')
  const [roomMessage, setRoomMessage] = useState('')
  const [propertyEditError, setPropertyEditError] = useState('')
  const [roomEditError, setRoomEditError] = useState('')
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(null)
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null)
  const [propertyEditForm, setPropertyEditForm] = useState<PropertyFormState>(initialPropertyForm)
  const [roomEditForm, setRoomEditForm] = useState<RoomEditFormState>({ name: '', room_number: '', bed_count: '1', room_style: 'standard', bathroom_access: 'shared', rent_amount: '', status: 'available', amenities: [] })
  const [propertyEditImage, setPropertyEditImage] = useState<File | null>(null)
  const [roomEditImage, setRoomEditImage] = useState<File | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [uploadingRoomId, setUploadingRoomId] = useState<string | null>(null)
  const [propertyLoadError, setPropertyLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [showPropertyForm, setShowPropertyForm] = useState(false)

  useEffect(() => {
    let isCurrent = true
    const loadProperties = () => {
      void apiRequest<{ items: PropertyRecord[] }>('/api/v1/properties')
        .then((response) => {
          if (!isCurrent) return
          setProperties(response.items)
          setPropertyLoadError('')
          setShowPropertyForm((current) => current || response.items.length === 0)
          setRoomForm((current) => current.property_id && response.items.some((property) => property.id === current.property_id)
            ? current
            : { ...current, property_id: response.items[0]?.id ?? '' })
        })
        .catch((error: unknown) => {
          if (isCurrent) setPropertyLoadError(formatUserError(error, 'Could not load your properties. Please try again.'))
        })
        .finally(() => {
          if (isCurrent) setLoading(false)
        })
    }
    loadProperties()
    window.addEventListener('boardly:owner-data-changed', loadProperties)

    return () => {
      isCurrent = false
      window.removeEventListener('boardly:owner-data-changed', loadProperties)
    }
  }, [])

  const selectedProperty = useMemo(
    () => properties.find((property) => property.id === roomForm.property_id) ?? null,
    [properties, roomForm.property_id],
  )

  const handlePropertyFieldChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = event.target
    setPropertyForm((current) => ({ ...current, [name]: value }))
  }

  const handleRoomFieldChange = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target
    setRoomForm((current) => ({ ...current, [name]: value }))
  }

  const handlePropertySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPropertyMessage('')
    if (!propertyImage) {
      setPropertyMessage('Choose a property photo before creating the property.')
      return
    }
    try {
      const payload = {
        ...propertyForm,
        postal_code: propertyForm.postal_code.trim(),
        description: propertyForm.description.trim(),
      }

      const createdProperty = await apiRequest<PropertyRecord>('/api/v1/properties', {
        method: 'POST',
        body: imageUploadBody(payload, propertyImage),
      })

      setProperties((current) => [createdProperty, ...current])
      setRoomForm((current) => ({ ...current, property_id: createdProperty.id }))
      setPropertyForm(initialPropertyForm)
      setPropertyImage(null)
      setPropertyMessage(`Property created: ${createdProperty.name}`)
      setShowPropertyForm(false)
      setRoomMessage(`Ready to add rooms to ${createdProperty.name}.`)
    } catch (error) {
      setPropertyMessage(formatUserError(error, 'Could not create the property. Please check the details and try again.'))
    }
  }

  const handleRoomSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRoomMessage('')

    if (!roomForm.property_id) {
      setRoomMessage('Create or select a property before adding a room.')
      return
    }

    try {
      const payload = {
        name: roomForm.name.trim(),
        room_number: roomForm.room_number.trim(),
        bed_count: Number(roomForm.bed_count),
        room_style: roomForm.room_style,
        bathroom_access: roomForm.bathroom_access,
        rent_amount: Number(roomForm.rent_amount),
        status: roomForm.status,
        amenities: roomForm.amenities,
      }

      const createdRoom = await apiRequest<RoomRecord>(`/api/v1/properties/${roomForm.property_id}/rooms`, {
        method: 'POST',
        body: imageUploadBody(payload, roomImage),
      })

      setProperties((current) => current.map((property) =>
        property.id === roomForm.property_id
          ? { ...property, rooms: [...(property.rooms ?? []), createdRoom], updated_at: createdRoom.updated_at }
          : property,
      ))
      setRoomForm((current) => ({ ...current, name: '', room_number: '', bed_count: '1', room_style: 'standard', bathroom_access: 'shared', rent_amount: '', status: 'available', amenities: [] }))
      setRoomImage(null)
      setRoomMessage(`Room created: ${createdRoom.name}`)
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (error) {
      setRoomMessage(formatUserError(error, 'Could not create the room. Please check the details and try again.'))
    }
  }

  const handleRoomDelete = async (room: RoomRecord) => {
    if (!window.confirm(`Delete ${room.name}? This is only available when the room has no assignments or stay requests.`)) return
    setRoomMessage('')
    try {
      await apiRequest<void>(`/api/v1/rooms/${room.id}`, { method: 'DELETE' })
      setProperties((current) => current.map((property) => ({
        ...property,
        rooms: property.rooms.filter((item) => item.id !== room.id),
      })))
      setRoomMessage(`Room deleted: ${room.name}`)
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (error) {
      setRoomMessage(formatUserError(error, 'Could not delete this room. It may have linked history.'))
    }
  }

  const handleRoomPhotoUpload = async (propertyId: string, room: RoomRecord, image: File | undefined) => {
    if (!image) return
    setUploadingRoomId(room.id)
    setRoomMessage('')
    try {
      const body = new FormData()
      body.set('image', image)
      const updated = await apiRequest<RoomRecord>(`/api/v1/rooms/${room.id}/image`, { method: 'PUT', body })
      setProperties((current) => current.map((property) => property.id === propertyId
        ? { ...property, rooms: property.rooms.map((item) => item.id === updated.id ? updated : item) }
        : property))
      setRoomMessage(`Room photo updated: ${updated.name}`)
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (error) {
      setRoomMessage(formatUserError(error, 'Could not upload the room photo. Please try another image.'))
    } finally {
      setUploadingRoomId(null)
    }
  }

  const handlePropertyUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingPropertyId) return
    setSavingEdit(true)
    setPropertyEditError('')
    setPropertyMessage('')
    try {
      if (propertyEditImage) {
        const body = new FormData()
        body.set('image', propertyEditImage)
        const imageUpdatedProperty = await apiRequest<PropertyRecord>(`/api/v1/properties/${editingPropertyId}/image`, { method: 'PUT', body })
        setProperties((current) => current.map((property) => property.id === imageUpdatedProperty.id ? imageUpdatedProperty : property))
      }
      const updatedProperty = await apiRequest<PropertyRecord>(`/api/v1/properties/${editingPropertyId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...propertyEditForm,
          name: propertyEditForm.name.trim(),
          address_line1: propertyEditForm.address_line1.trim(),
          barangay: propertyEditForm.barangay.trim(),
          city: propertyEditForm.city.trim(),
          province: propertyEditForm.province.trim(),
          postal_code: propertyEditForm.postal_code.trim(),
          description: propertyEditForm.description.trim(),
        }),
      })
      setProperties((current) => current.map((property) => property.id === updatedProperty.id ? updatedProperty : property))
      setEditingPropertyId(null)
      setPropertyEditImage(null)
      setPropertyMessage(`Property updated: ${updatedProperty.name}`)
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (error) {
      setPropertyEditError(formatUserError(error, 'Could not save your property changes. Please try again.'))
    } finally {
      setSavingEdit(false)
    }
  }

  const handleRoomUpdate = async (event: FormEvent<HTMLFormElement>, propertyId: string, room: RoomRecord) => {
    event.preventDefault()
    setSavingEdit(true)
    setRoomEditError('')
    setRoomMessage('')
    try {
      const payload: { name: string; room_number: string; bed_count: number; room_style: string; bathroom_access: string; rent_amount: string; status?: string; amenities: string[] } = {
        name: roomEditForm.name.trim(),
        room_number: roomEditForm.room_number.trim(),
        bed_count: Number(roomEditForm.bed_count),
        room_style: roomEditForm.room_style,
        bathroom_access: roomEditForm.bathroom_access,
        rent_amount: roomEditForm.rent_amount,
        amenities: roomEditForm.amenities,
      }
      if (room.status !== 'occupied') payload.status = roomEditForm.status
      if (roomEditImage) {
        const body = new FormData()
        body.set('image', roomEditImage)
        const imageUpdatedRoom = await apiRequest<RoomRecord>(`/api/v1/rooms/${room.id}/image`, { method: 'PUT', body })
        setProperties((current) => current.map((property) => property.id === propertyId
          ? { ...property, rooms: property.rooms.map((item) => item.id === imageUpdatedRoom.id ? imageUpdatedRoom : item) }
          : property))
      }
      const updatedRoom = await apiRequest<RoomRecord>(`/api/v1/rooms/${room.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      setProperties((current) => current.map((property) => property.id === propertyId
        ? { ...property, rooms: property.rooms.map((item) => item.id === updatedRoom.id ? updatedRoom : item) }
        : property))
      setEditingRoomId(null)
      setRoomEditImage(null)
      setRoomMessage(`Room updated: ${updatedRoom.name}`)
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (error) {
      setRoomEditError(formatUserError(error, 'Could not save your room changes. Please try again.'))
    } finally {
      setSavingEdit(false)
    }
  }

  return (
    <section className="panel" style={{ marginTop: '1.5rem', padding: '1.25rem' }}>
      <div className="panel-header">
        <div>
          <h2>Owner property setup</h2>
          <p className="owner-muted-copy" style={{ margin: '0.25rem 0 0' }}>Create and manage your persistent property and room records.</p>
        </div>
        <button type="button" className="button button-primary" onClick={() => { setShowPropertyForm(true); setPropertyMessage('') }}>Add property</button>
      </div>

      <div style={{ display: 'grid', gap: '1.25rem', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', marginTop: '1rem' }}>
        {showPropertyForm && <form aria-label="Create property form" onSubmit={handlePropertySubmit} style={{ display: 'grid', gap: '0.8rem' }}>
          <h3 style={{ margin: 0 }}>Create property</h3>
          <div style={{ display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <input name="name" value={propertyForm.name} onChange={handlePropertyFieldChange} placeholder="Property name" required />
            <input name="address_line1" value={propertyForm.address_line1} onChange={handlePropertyFieldChange} placeholder="Address line 1" required />
            <input name="barangay" value={propertyForm.barangay} onChange={handlePropertyFieldChange} placeholder="Barangay" required />
            <input name="city" value={propertyForm.city} onChange={handlePropertyFieldChange} placeholder="City" required />
            <input name="province" value={propertyForm.province} onChange={handlePropertyFieldChange} placeholder="Province" required />
            <input name="postal_code" value={propertyForm.postal_code} onChange={handlePropertyFieldChange} placeholder="Postal code" required />
            <select name="status" value={propertyForm.status} onChange={handlePropertyFieldChange}>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <textarea name="description" value={propertyForm.description} onChange={handlePropertyFieldChange} placeholder="Short description" rows={3} />
          <ImagePicker id="new-property-image" label="Property cover photo" image={propertyImage} required onChange={setPropertyImage} />
          <AmenityChoices legend="Property amenities" options={propertyAmenityOptions} selected={propertyForm.amenities} onChange={(amenities) => setPropertyForm((current) => ({ ...current, amenities }))} />
          <button type="submit" className="button button-primary" disabled={loading}>Create property</button>
          {propertyMessage && <div className="storage-notice" role="status">{propertyMessage}</div>}
          <button type="button" className="button button-secondary" onClick={() => { setShowPropertyForm(false); setPropertyForm(initialPropertyForm); setPropertyImage(null); setPropertyMessage('') }}>Cancel</button>
        </form>}

        <form aria-label="Create room form" onSubmit={handleRoomSubmit} style={{ display: 'grid', gap: '0.8rem' }}>
          <h3 style={{ margin: 0 }}>Add room</h3>
          <ImagePicker id="new-room-image" label="Room photo" image={roomImage} onChange={setRoomImage} />
          <select name="property_id" value={roomForm.property_id} onChange={handleRoomFieldChange} required>
            <option value="">Select a property</option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>{property.name}</option>
            ))}
          </select>
          <input name="name" value={roomForm.name} onChange={handleRoomFieldChange} placeholder="Room name" required />
          <input name="room_number" value={roomForm.room_number} onChange={handleRoomFieldChange} placeholder="Room number (e.g. 101)" maxLength={32} required />
          <div className="owner-room-config-grid">
            <label>Room style<select name="room_style" value={roomForm.room_style} onChange={handleRoomFieldChange}><option value="standard">Standard</option><option value="studio">Studio</option></select></label>
            <label>Bathroom access<select name="bathroom_access" value={roomForm.bathroom_access} onChange={handleRoomFieldChange}><option value="shared">Shared bathroom</option><option value="private">Private bathroom</option></select></label>
            <label>Monthly rent<input name="rent_amount" value={roomForm.rent_amount} onChange={handleRoomFieldChange} placeholder="Rent amount" type="number" min="1" required /></label>
          </div>
          <label>Beds in this room<input name="bed_count" value={roomForm.bed_count} onChange={handleRoomFieldChange} type="number" min="1" max="100" step="1" required /><small>{!roomForm.bed_count ? 'Room type is determined by the bed count.' : Number(roomForm.bed_count) === 1 ? 'Room type: single occupancy. More than one bed becomes a shared room.' : `Room type: ${roomForm.bed_count}-bed shared room.`}</small></label>
          <select name="status" value={roomForm.status} onChange={handleRoomFieldChange}>
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="maintenance">Maintenance</option>
          </select>
          <AmenityChoices legend="Room amenities" options={roomAmenityOptions} selected={roomForm.amenities} onChange={(amenities) => setRoomForm((current) => ({ ...current, amenities }))} />
          <button type="submit" className="button button-secondary">Add room</button>
          {roomMessage && <div className="storage-notice" role="status">{roomMessage}</div>}
        </form>
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <h3 style={{ margin: '0 0 0.75rem' }}>Current property list</h3>
        {loading ? (
          <p className="owner-muted-copy" role="status">Loading properties…</p>
        ) : propertyLoadError ? (
          <p className="owner-error-copy" role="alert">Unable to load properties: {propertyLoadError}</p>
        ) : properties.length === 0 ? (
          <p className="owner-muted-copy">No properties created yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {properties.map((property) => (
              <div key={property.id} className="owner-record-card" style={{ borderRadius: '12px', padding: '0.75rem' }}>
                <div className="owner-property-cover">
                  {property.image_url
                    ? <img src={property.image_url} alt="" />
                    : <div className="owner-property-cover-placeholder" aria-hidden="true">Add a property photo to personalize this cover</div>}
                  <div className="owner-property-cover-copy">
                    <span>PROPERTY</span>
                    <strong>{property.name}</strong>
                    <small>{property.address_line1}, {property.city}</small>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center' }}>
                  <strong>{property.name}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="owner-muted-copy" style={{ fontSize: '0.8rem' }}>{property.status}</span>
                    <button type="button" className="button button-secondary" aria-label={`Edit property ${property.name}`} onClick={() => {
                      setPropertyEditForm({
                        name: property.name,
                        address_line1: property.address_line1,
                        barangay: property.barangay,
                        city: property.city,
                        province: property.province,
                        postal_code: property.postal_code,
                        description: property.description,
                        status: property.status,
                        amenities: property.amenities,
                      })
                      setEditingPropertyId(property.id)
                      setPropertyEditError('')
                    }}>Edit</button>
                  </div>
                </div>
                <div className="owner-muted-copy" style={{ marginTop: '0.25rem' }}>
                  {property.address_line1}, {property.barangay}, {property.city}, {property.province} {property.postal_code}
                </div>
                <p className="owner-muted-copy" style={{ margin: '0.5rem 0' }} aria-label="Saved property amenities">
                  Property amenities: {property.amenities.length ? property.amenities.map((key) => propertyAmenityLabels[key] ?? key).join(' · ') : 'None'}
                </p>
                {editingPropertyId === property.id && (
                  <form aria-label={`Edit property ${property.name}`} onSubmit={handlePropertyUpdate} style={{ display: 'grid', gap: '0.5rem', marginTop: '0.75rem' }}>
                    <input aria-label="Edit property name" value={propertyEditForm.name} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, name: event.target.value })} required />
                    <input aria-label="Edit address line 1" value={propertyEditForm.address_line1} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, address_line1: event.target.value })} required />
                    <input aria-label="Edit barangay" value={propertyEditForm.barangay} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, barangay: event.target.value })} required />
                    <input aria-label="Edit city" value={propertyEditForm.city} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, city: event.target.value })} required />
                    <input aria-label="Edit province" value={propertyEditForm.province} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, province: event.target.value })} required />
                    <input aria-label="Edit postal code" value={propertyEditForm.postal_code} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, postal_code: event.target.value })} required />
                    <textarea aria-label="Edit description" value={propertyEditForm.description} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, description: event.target.value })} rows={2} />
                    <ImagePicker id={`edit-property-image-${property.id}`} label="Replace property photo" image={propertyEditImage} currentImageUrl={property.image_url} onChange={setPropertyEditImage} />
                    <select aria-label="Edit property status" value={propertyEditForm.status} onChange={(event) => setPropertyEditForm({ ...propertyEditForm, status: event.target.value })}>
                      <option value="draft">Draft</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
                    </select>
                    <AmenityChoices legend="Property amenities" options={propertyAmenityOptions} selected={propertyEditForm.amenities} onChange={(amenities) => setPropertyEditForm((current) => ({ ...current, amenities }))} />
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button type="submit" className="button button-primary" disabled={savingEdit}>Save property changes</button>
                      <button type="button" className="button button-secondary" disabled={savingEdit} onClick={() => { setEditingPropertyId(null); setPropertyEditImage(null) }}>Cancel</button>
                    </div>
                    {propertyEditError && <p className="owner-error-copy" role="alert">{propertyEditError}</p>}
                  </form>
                )}
                <div style={{ marginTop: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {(property.rooms ?? []).map((room) => (
                    <article key={room.id} className="owner-info-card" style={{ display: 'grid', gap: '0.35rem', borderRadius: '10px', padding: '0.65rem', fontSize: '0.8rem' }}>
                      {room.image_url
                        ? <img className="owner-room-image" src={room.image_url} alt={`${room.name} photo`} />
                        : <div className="owner-room-image-placeholder">No room photo yet · use Edit room to add one</div>}
                      <strong>Room {room.room_number ?? '—'} · {room.name} · {room.bed_count ?? '—'} bed{room.bed_count === 1 ? '' : 's'} · {room.bed_count === null ? 'Occupancy unavailable' : room.bed_count === 1 ? 'Single occupancy' : 'Shared room'} · {room.room_style === 'studio' ? 'Studio' : 'Standard'} · {room.bathroom_access === 'private' ? 'Private bathroom' : 'Shared bathroom'} · ₱{room.rent_amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      <span>{room.status === 'occupied' ? 'Occupied · active assignment' : room.availability_status}</span>
                      <label className="owner-room-photo-action">{uploadingRoomId === room.id ? 'Uploading photo…' : room.image_url ? 'Change room photo' : 'Add room photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingRoomId === room.id} onChange={(event) => { void handleRoomPhotoUpload(property.id, room, event.currentTarget.files?.[0]); event.currentTarget.value = '' }} /></label>
                      <span aria-label={`Saved room amenities for ${room.name}`}>
                        Room amenities: {room.amenities.length ? room.amenities.map((key) => roomAmenityLabels[key] ?? key).join(' · ') : 'None'}
                      </span>
                      {editingRoomId === room.id ? (
                        <form aria-label={`Edit room ${room.name}`} onSubmit={(event) => void handleRoomUpdate(event, property.id, room)} style={{ display: 'grid', gap: '0.4rem' }}>
                          <ImagePicker id={`edit-room-image-${room.id}`} label="Replace room photo" image={roomEditImage} currentImageUrl={room.image_url} onChange={setRoomEditImage} />
                          <input aria-label="Edit room name" value={roomEditForm.name} onChange={(event) => setRoomEditForm({ ...roomEditForm, name: event.target.value })} required />
                          <input aria-label="Edit room number" value={roomEditForm.room_number} onChange={(event) => setRoomEditForm({ ...roomEditForm, room_number: event.target.value })} maxLength={32} required />
                          <label>Beds in this room<input aria-label="Edit bed count" value={roomEditForm.bed_count} onChange={(event) => setRoomEditForm({ ...roomEditForm, bed_count: event.target.value })} type="number" min="1" max="100" step="1" required /></label>
                          <label>Room style<select aria-label="Edit room style" value={roomEditForm.room_style} onChange={(event) => setRoomEditForm({ ...roomEditForm, room_style: event.target.value })}><option value="standard">Standard</option><option value="studio">Studio</option></select></label>
                          <label>Bathroom access<select aria-label="Edit bathroom access" value={roomEditForm.bathroom_access} onChange={(event) => setRoomEditForm({ ...roomEditForm, bathroom_access: event.target.value })}><option value="shared">Shared bathroom</option><option value="private">Private bathroom</option></select></label>
                          <small>{!roomEditForm.bed_count ? 'Room type is determined by the bed count.' : Number(roomEditForm.bed_count) === 1 ? 'Room type: single occupancy. More than one bed becomes a shared room.' : `Room type: ${roomEditForm.bed_count}-bed shared room.`}</small>
                          <input aria-label="Edit rent amount" value={roomEditForm.rent_amount} onChange={(event) => setRoomEditForm({ ...roomEditForm, rent_amount: event.target.value })} inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?" required />
                          {room.status === 'occupied'
                            ? <p role="status">Availability is controlled by the active assignment.</p>
                            : <select aria-label="Edit room availability" value={roomEditForm.status} onChange={(event) => setRoomEditForm({ ...roomEditForm, status: event.target.value })}><option value="available">Available</option><option value="reserved">Reserved</option><option value="maintenance">Maintenance</option></select>}
                          <AmenityChoices legend="Room amenities" options={roomAmenityOptions} selected={roomEditForm.amenities} onChange={(amenities) => setRoomEditForm((current) => ({ ...current, amenities }))} />
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button type="submit" className="button button-primary" disabled={savingEdit}>Save room changes</button>
                            <button type="button" className="button button-secondary" disabled={savingEdit} onClick={() => { setEditingRoomId(null); setRoomEditImage(null) }}>Cancel</button>
                          </div>
                          {roomEditError && <p className="owner-error-copy" role="alert">{roomEditError}</p>}
                        </form>
                      ) : (
                        <div className="owner-room-actions"><button type="button" className="button button-secondary" aria-label={`Edit room ${room.name}`} onClick={() => {
                          setRoomEditForm({ name: room.name, room_number: room.room_number ?? '', bed_count: String(room.bed_count ?? 1), room_style: room.room_style ?? (room.room_type === 'studio' ? 'studio' : 'standard'), bathroom_access: room.bathroom_access ?? (room.room_type === 'private-bath' ? 'private' : 'shared'), rent_amount: String(room.rent_amount), status: room.availability_status, amenities: room.amenities })
                          setRoomEditImage(null)
                          setEditingRoomId(room.id)
                          setRoomEditError('')
                        }}>Edit room or photo</button><button type="button" className="button button-danger" aria-label={`Delete room ${room.name}`} onClick={() => void handleRoomDelete(room)}>Delete room</button></div>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedProperty && (
        <div style={{ marginTop: '1rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
          <h4 style={{ margin: 0 }}>Selected property: {selectedProperty.name}</h4>
          <p className="owner-muted-copy" style={{ margin: '0.5rem 0 0' }}>
            {selectedProperty.rooms.length} room{selectedProperty.rooms.length === 1 ? '' : 's'} currently linked.
          </p>
        </div>
      )}
    </section>
  )
}
