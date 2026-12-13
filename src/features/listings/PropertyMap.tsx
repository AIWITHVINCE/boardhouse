import { useEffect } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export type MapProperty = {
  id: string
  name: string
  address: string
  city: string
  latitude: number
  longitude: number
  price?: number
}

type PropertyMapProps = {
  properties: MapProperty[]
  selectedId?: string
  center: [number, number]
  zoom?: number
  bounds?: [number, number][]
  editable?: boolean
  restrictToPhilippines?: boolean
  onSelect?: (id: string) => void
  onPositionChange?: (position: [number, number]) => void
}

function createPin(property: MapProperty, selected: boolean) {
  const label = property.price === undefined
    ? '<span class="pin-dot"><i></i></span>'
    : `<span class="pin-price">${Math.round(property.price / 100) / 10}k</span>`

  return L.divIcon({
    className: `boardly-map-pin${selected ? ' selected' : ''}`,
    html: `<span class="pin-shadow">${label}<i class="pin-point"></i></span>`,
    iconSize: property.price === undefined ? [28, 36] : [50, 44],
    iconAnchor: property.price === undefined ? [14, 34] : [25, 42],
    popupAnchor: [0, -39],
  })
}

function MapClickHandler({ onPositionChange }: { onPositionChange?: (position: [number, number]) => void }) {
  useMapEvents({
    click(event) {
      onPositionChange?.([event.latlng.lat, event.latlng.lng])
    },
  })
  return null
}

function RecenterMap({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.6 })
  }, [center, map, zoom])
  return null
}

function FitMapBounds({ bounds }: { bounds?: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (bounds && bounds.length > 1) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 13, animate: true })
    }
  }, [bounds, map])
  return null
}

export default function PropertyMap({
  properties,
  selectedId,
  center,
  zoom = 13,
  bounds,
  editable = false,
  restrictToPhilippines = false,
  onSelect,
  onPositionChange,
}: PropertyMapProps) {
  const philippinesBounds = restrictToPhilippines
    ? L.latLngBounds([4.5, 116], [21.5, 127])
    : undefined

  return (
    <MapContainer center={center} zoom={zoom} minZoom={restrictToPhilippines ? 5 : undefined} maxBounds={philippinesBounds} maxBoundsViscosity={restrictToPhilippines ? 1 : undefined} scrollWheelZoom={false} className={`property-map${editable ? ' is-editable' : ''}`}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <RecenterMap center={center} zoom={zoom} />
      <FitMapBounds bounds={bounds} />
      {editable && <MapClickHandler onPositionChange={onPositionChange} />}
      {properties.map((property) => (
        <Marker
          key={property.id}
          position={[property.latitude, property.longitude]}
          icon={createPin(property, selectedId === property.id)}
          draggable={editable && property.id === 'owner-location'}
          eventHandlers={{
            click: () => onSelect?.(property.id),
            dragend(event) {
              const position = event.target.getLatLng()
              onPositionChange?.([position.lat, position.lng])
            },
          }}
        >
          <Popup>
            <strong>{property.name}</strong>
            <br />
            {property.address}, {property.city}
            {property.price !== undefined && <><br /><strong>₱{property.price.toLocaleString('en-PH')}/month</strong></>}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  )
}
