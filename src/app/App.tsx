import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import boardlyLogo from '../assets/boardly-logo.png'
import PropertyMap from '../features/listings/PropertyMap'
import type { MapProperty } from '../features/listings/PropertyMap'
import '../styles/App.css'
import OwnerPropertySetup from '../features/properties/OwnerPropertySetup'
import TenantManagement from '../features/tenants/TenantManagement'
import FinanceManagement from '../features/finances/FinanceManagement'
import ReportsManagement from '../features/finances/ReportsManagement'
import { authRequest, formatUserError, getFrontendMode, logoutSession } from '../features/auth/api'
import type { AuthResponse } from '../features/auth/api'
import { fetchPublicListings } from '../features/listings/api'
import type { PublicListing } from '../features/listings/api'
import { getSummary, listFinanceProperties, listRecentPayments } from '../features/finances/api'
import type { DashboardSummary, RecentPayment } from '../features/finances/api'
import type { PropertyOption } from '../features/tenants/api'
import VerificationManagement from '../features/verification/VerificationManagement'
import ReviewerDashboard from '../features/verification/ReviewerDashboard'
import AccountPrivacyControls from '../features/account/AccountPrivacyControls'
import PrivacyClosureDashboard from '../features/account/PrivacyClosureDashboard'
import OwnerProfile from '../features/account/OwnerProfile'
import { canUseOwnerPlanFeature, minimumPlanForFeature, normalizeOwnerPlan, ownerPlanNames } from '../features/plans/planAccess'
import type { OwnerPlanCode, OwnerPlanFeature } from '../features/plans/planAccess'

const AuthExperience = lazy(() => import('../features/auth/AuthExperience'))

type IconName =
  | 'grid'
  | 'building'
  | 'door'
  | 'users'
  | 'receipt'
  | 'chart'
  | 'settings'
  | 'search'
  | 'bell'
  | 'chevron'
  | 'arrow-up'
  | 'arrow-down'
  | 'plus'
  | 'dots'
  | 'calendar'
  | 'download'
  | 'clock'
  | 'sparkles'
  | 'send'
  | 'close'
  | 'map'
  | 'message'
  | 'check'
  | 'wallet'
  | 'shield'

type Tenant = {
  name: string
  initials: string
  room: string
  amount: number
  dueDate: string
  status: 'Paid' | 'Due soon' | 'Overdue'
  presence_status: 'unknown' | 'at_property' | 'away' | 'at_home'
  color: string
}

type Room = {
  name: string
  room_number: string
  bed_count: number
  type: string
  rent: number
  status: 'Occupied' | 'Vacant' | 'Reserved'
  amenities: string[]
  tenant?: string
  imageUrl?: string
}

type Expense = {
  id: string
  item: string
  category: string
  date: string
  amount: number
}

type PropertyLocation = {
  address: string
  barangay: string
  city: string
  province: string
  postalCode: string
  latitude: number
  longitude: number
}

type PreviewProperty = {
  id: string
  name: string
  address: string
  barangay: string
  city: string
  province: string
  postalCode: string
  amenities: string[]
  curfew: string
  genderPolicy: GenderPolicy
  rooms: Room[]
}

type GenderPolicy = 'All genders' | 'Men only' | 'Women only' | 'Separate rooms for men and women'

type AppearanceTheme = 'dark'
type AppearancePreference = { theme: AppearanceTheme; accentColor: string; backgroundColor: string }

const appearancePresets = [
  { name: 'Boardly Navy', backgroundColor: '#07131f', accentColor: '#49d5be' },
  { name: 'Deep Lagoon', backgroundColor: '#08221f', accentColor: '#5adbc4' },
  { name: 'Midnight Teal', backgroundColor: '#0a202b', accentColor: '#39bca9' },
  { name: 'Ocean Slate', backgroundColor: '#101a2b', accentColor: '#70dfcd' },
] as const

const defaultAppearance: AppearancePreference = { theme: 'dark', accentColor: appearancePresets[0].accentColor, backgroundColor: appearancePresets[0].backgroundColor }

function getReadableAccentText(hexColor: string): string {
  const red = Number.parseInt(hexColor.slice(1, 3), 16) / 255
  const green = Number.parseInt(hexColor.slice(3, 5), 16) / 255
  const blue = Number.parseInt(hexColor.slice(5, 7), 16) / 255
  const luminance = [red, green, blue].map((channel) => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
  const relativeLuminance = 0.2126 * luminance[0] + 0.7152 * luminance[1] + 0.0722 * luminance[2]
  const whiteContrast = 1.05 / (relativeLuminance + 0.05)
  return whiteContrast >= 4.5 ? '#ffffff' : '#081628'
}

function loadAppearancePreference(): AppearancePreference {
  try {
    const accentColor = window.localStorage.getItem('boardly-owner-accent')
    const backgroundColor = window.localStorage.getItem('boardly-owner-background')
    const savedPreset = appearancePresets.find((preset) => preset.accentColor === accentColor && preset.backgroundColor === backgroundColor)
    return savedPreset ? { theme: 'dark', ...savedPreset } : defaultAppearance
  } catch {
    return defaultAppearance
  }
}

type StayRequest = {
  id: string
  propertyId: string
  propertyName: string
  roomName: string
  renterName: string
  renterPhone: string
  monthlyRent: number
  message: string
  createdAt: string
  status: 'Pending' | 'Accepted' | 'Declined'
  movedIn: boolean
}

type ConversationMessage = {
  id: string
  sender: 'renter' | 'owner'
  text: string
  sentAt: string
}

type Conversation = {
  id: string
  propertyId: string
  propertyName: string
  renterName: string
  messages: ConversationMessage[]
}

type RentPayment = {
  id: string
  requestId: string
  renterName: string
  propertyName: string
  roomName: string
  amount: number
  period: string
  paidAt: string
  method: 'Owner-recorded sample'
}

type DemoPaymentReceipt = {
  id: string
  receiptNumber: string
  requestId: string
  renterName: string
  propertyName: string
  roomName: string
  amount: number
  period: string
  paidAt: string
  method: 'Cash' | 'GCash'
}

type DashboardData = {
  tenants: Tenant[]
  rooms: Room[]
  expenses: Expense[]
  location: PropertyLocation
  propertyAmenities: string[]
  curfew: string
  genderPolicy: GenderPolicy
  requests: StayRequest[]
  conversations: Conversation[]
  payments: RentPayment[]
  demoReceipts: DemoPaymentReceipt[]
}

type ModalState =
  | { type: 'property' }
  | { type: 'tenant' }
  | { type: 'room' }
  | { type: 'expense'; expense?: Expense }
  | { type: 'payment'; tenant: Tenant }
  | { type: 'room-status'; room: Room }
  | null

type AssistantMessage = {
  id: string
  role: 'assistant' | 'owner'
  text: string
}

const initialTenants: Tenant[] = [
  { name: 'Sofia Reyes', initials: 'SR', room: 'Room 02', amount: 8500, dueDate: sampleDate(5), status: 'Paid', presence_status: 'at_property', color: 'lavender' },
  { name: 'Miguel Santos', initials: 'MS', room: 'Room 04', amount: 4500, dueDate: sampleDate(8), status: 'Due soon', presence_status: 'away', color: 'peach' },
  { name: 'Ava Cruz', initials: 'AC', room: 'Room 07', amount: 9000, dueDate: sampleDate(10), status: 'Paid', presence_status: 'at_property', color: 'mint' },
  { name: 'Noah Garcia', initials: 'NG', room: 'Room 11', amount: 2000, dueDate: sampleDate(-1), status: 'Overdue', presence_status: 'at_home', color: 'blue' },
  { name: 'Ella Mendoza', initials: 'EM', room: 'Room 15', amount: 7000, dueDate: sampleDate(12), status: 'Paid', presence_status: 'at_property', color: 'peach' },
  { name: 'Liam Flores', initials: 'LF', room: 'Room 18', amount: 8000, dueDate: sampleDate(15), status: 'Due soon', presence_status: 'away', color: 'lavender' },
  { name: 'Mia Bautista', initials: 'MB', room: 'Room 20', amount: 7500, dueDate: sampleDate(17), status: 'Paid', presence_status: 'at_property', color: 'mint' },
  { name: 'Ethan Lim', initials: 'EL', room: 'Room 22', amount: 8000, dueDate: sampleDate(-2), status: 'Overdue', presence_status: 'at_home', color: 'blue' },
  { name: 'Grace Navarro', initials: 'GN', room: 'Room 05', amount: 7000, dueDate: sampleDate(22), status: 'Paid', presence_status: 'at_property', color: 'lavender' },
  { name: 'Daniel Reyes', initials: 'DR', room: 'Room 01', amount: 6500, dueDate: sampleDate(24), status: 'Paid', presence_status: 'at_property', color: 'blue' },
]

const demoRoomPhotos = Array.from({ length: 8 }, (_, index) => `/demo-rooms/room-${String(index + 1).padStart(2, '0')}.jpg`)

const initialRooms = ([
  { name: 'Room 01', room_number: '01', bed_count: 1, type: 'Single · Shared bath', rent: 6500, status: 'Occupied', amenities: ['Free Wi-Fi'], tenant: 'Daniel Reyes' },
  { name: 'Room 02', room_number: '02', bed_count: 1, type: 'Single · Private bath', rent: 8500, status: 'Occupied', amenities: ['Air conditioning'], tenant: 'Sofia Reyes' },
  { name: 'Room 03', room_number: '03', bed_count: 2, type: 'Shared · 2 beds', rent: 5000, status: 'Vacant', amenities: ['Free Wi-Fi'] },
  { name: 'Room 04', room_number: '04', bed_count: 1, type: 'Single · Shared bath', rent: 4500, status: 'Occupied', amenities: [], tenant: 'Miguel Santos' },
  { name: 'Room 05', room_number: '05', bed_count: 1, type: 'Single · Shared bath', rent: 7000, status: 'Occupied', amenities: [], tenant: 'Grace Navarro' },
  { name: 'Room 06', room_number: '06', bed_count: 1, type: 'Single · Private bath', rent: 9000, status: 'Vacant', amenities: ['Air conditioning', 'Private bathroom'] },
  { name: 'Room 07', room_number: '07', bed_count: 1, type: 'Single · Shared bath', rent: 9000, status: 'Occupied', amenities: ['Air conditioning'], tenant: 'Ava Cruz' },
  { name: 'Room 08', room_number: '08', bed_count: 2, type: 'Shared · 2 beds', rent: 5500, status: 'Vacant', amenities: ['Free Wi-Fi'] },
  { name: 'Room 11', room_number: '11', bed_count: 1, type: 'Single · Shared bath', rent: 2000, status: 'Occupied', amenities: [], tenant: 'Noah Garcia' },
  { name: 'Room 15', room_number: '15', bed_count: 1, type: 'Single · Shared bath', rent: 7000, status: 'Occupied', amenities: [], tenant: 'Ella Mendoza' },
  { name: 'Room 18', room_number: '18', bed_count: 1, type: 'Single · Private bath', rent: 8000, status: 'Occupied', amenities: ['Air conditioning'], tenant: 'Liam Flores' },
  { name: 'Room 20', room_number: '20', bed_count: 1, type: 'Single · Shared bath', rent: 7500, status: 'Occupied', amenities: [], tenant: 'Mia Bautista' },
  { name: 'Room 22', room_number: '22', bed_count: 1, type: 'Single · Shared bath', rent: 8000, status: 'Occupied', amenities: [], tenant: 'Ethan Lim' },
] satisfies Room[]).map((room, index) => ({ ...room, imageUrl: demoRoomPhotos[index % demoRoomPhotos.length] }))

const initialExpenses: Expense[] = [
  { id: 'expense-electricity', item: 'Electricity', category: 'Utilities', date: sampleDate(-3), amount: 8000 },
  { id: 'expense-water', item: 'Water', category: 'Utilities', date: sampleDate(-3), amount: 3500 },
  { id: 'expense-internet', item: 'Internet', category: 'Utilities', date: sampleDate(-4), amount: 2000 },
  { id: 'expense-maintenance', item: 'Maintenance', category: 'Maintenance', date: sampleDate(-5), amount: 4000 },
  { id: 'expense-supplies', item: 'House supplies', category: 'Supplies', date: sampleDate(-6), amount: 8000 },
]

const initialLocation: PropertyLocation = {
  address: '123 Mango Avenue',
  barangay: 'Kamputhaw',
  city: 'Cebu City',
  province: 'Cebu',
  postalCode: '6000',
  latitude: 10.3171,
  longitude: 123.9003,
}

const demoMapLocations: Array<Omit<PropertyLocation, 'address' | 'latitude' | 'longitude'> & {
  cityCenter: [number, number]
  addressLabel: string
}> = [
  { barangay: 'Kamputhaw', city: 'Cebu City', province: 'Cebu', postalCode: '6000', cityCenter: [10.3157, 123.8854], addressLabel: 'Cebu City map location' },
  { barangay: 'Poblacion', city: 'Tandag City', province: 'Surigao del Sur', postalCode: '8300', cityCenter: [9.0783, 126.1989], addressLabel: 'Tandag City map location' },
  { barangay: 'Poblacion', city: 'Makati City', province: 'Metro Manila', postalCode: '1200', cityCenter: [14.5547, 121.0244], addressLabel: 'Makati City map location' },
  { barangay: 'Poblacion', city: 'Davao City', province: 'Davao del Sur', postalCode: '8000', cityCenter: [7.0731, 125.6110], addressLabel: 'Davao City map location' },
]

function getLocationDetailsFromMap(latitude: number, longitude: number): PropertyLocation {
  const nearestLocation = demoMapLocations.reduce((nearest, candidate) => {
    const nearestDistance = Math.hypot(nearest.cityCenter[0] - latitude, nearest.cityCenter[1] - longitude)
    const candidateDistance = Math.hypot(candidate.cityCenter[0] - latitude, candidate.cityCenter[1] - longitude)
    return candidateDistance < nearestDistance ? candidate : nearest
  })

  return {
    address: nearestLocation.addressLabel,
    barangay: nearestLocation.barangay,
    city: nearestLocation.city,
    province: nearestLocation.province,
    postalCode: nearestLocation.postalCode,
    latitude,
    longitude,
  }
}

const propertyAmenityOptions = ['CCTV', 'Free Wi-Fi', 'Laundry area', 'Kitchen access', 'Parking', 'Study area', '24/7 water', 'Generator']
const roomAmenityOptions = ['Free Wi-Fi', 'Air conditioning', 'Private bathroom', 'Study desk', 'Wardrobe', 'Window']
const renterAmenityOptions = [...new Set([...propertyAmenityOptions, ...roomAmenityOptions])]

const otherListings = [
  {
    id: 'sunrise-boarding',
    imageUrl: '/demo-properties/property-2.jpg',
    name: 'Sunrise Boarding House',
    owner: 'Jamie Dela Cruz',
    address: '45 A. Mabini Street',
    barangay: 'Poblacion',
    city: 'Makati City',
    province: 'Metro Manila',
    postalCode: '1210',
    latitude: 14.5654,
    longitude: 121.0326,
    description: 'A bright, friendly home close to offices, shops, and public transport.',
    amenities: ['CCTV', 'Free Wi-Fi', 'Laundry area', 'Parking'],
    curfew: '10:00 PM',
    genderPolicy: 'All genders' as GenderPolicy,
    rooms: [{ name: 'Room 03 · Shared', rent: 6500, amenities: ['Free Wi-Fi', 'Study desk'] }, { name: 'Room 08 · Single', rent: 9500, amenities: ['Air conditioning', 'Private bathroom'] }],
  },
  {
    id: 'garden-house',
    imageUrl: '/demo-properties/property-3.jpg',
    name: 'Garden House',
    owner: 'Jamie Dela Cruz',
    address: '18 Jacinto Extension',
    barangay: 'Buhangin',
    city: 'Davao City',
    province: 'Davao del Sur',
    postalCode: '8000',
    latitude: 7.1045,
    longitude: 125.6128,
    description: 'Quiet rooms with a shared garden and convenient city access.',
    amenities: ['Free Wi-Fi', 'Kitchen access', 'Study area'],
    curfew: 'No curfew',
    genderPolicy: 'Women only' as GenderPolicy,
    rooms: [{ name: 'Room 02 · Shared', rent: 5000, amenities: ['Free Wi-Fi'] }, { name: 'Room 05 · Single', rent: 7500, amenities: ['Study desk', 'Wardrobe'] }],
  },
].map((listing, listingIndex) => ({
  ...listing,
  rooms: listing.rooms.map((room, roomIndex) => ({ ...room, imageUrl: demoRoomPhotos[4 + listingIndex * 2 + roomIndex] })),
}))

type MarketListing = MapProperty & {
  imageUrl?: string
  isExample?: boolean
  owner: string
  barangay: string
  province: string
  postalCode: string
  description: string
  amenities: string[]
  curfew: string
  genderPolicy: GenderPolicy
  rooms: { name: string; roomNumber?: string | null; bedCount?: number | null; roomType?: string; roomStyle?: string; bathroomAccess?: string; rent: number; amenities: string[]; imageUrl?: string }[]
  isOwnerProperty: boolean
}
type FocusedRenterRoom = { room: MarketListing['rooms'][number]; propertyName: string }

const syntheticPropertyLocations = [
  { id: 'sample-mindanao-davao', name: 'Davao Garden Boarding House', barangay: 'Poblacion District', city: 'Davao City', province: 'Davao del Sur', postalCode: '8000', latitude: 7.0731, longitude: 125.6128, rent: 5200 },
  { id: 'sample-mindanao-cdo', name: 'Cagayan de Oro City Rooms', barangay: 'Nazareth', city: 'Cagayan de Oro City', province: 'Misamis Oriental', postalCode: '9000', latitude: 8.4542, longitude: 124.6319, rent: 4800 },
  { id: 'sample-mindanao-gensan', name: 'General Santos Harbor Stay', barangay: 'City Heights', city: 'General Santos City', province: 'South Cotabato', postalCode: '9500', latitude: 6.1164, longitude: 125.1716, rent: 4500 },
  { id: 'sample-mindanao-zamboanga', name: 'Zamboanga Vista Boarding', barangay: 'Tetuan', city: 'Zamboanga City', province: 'Zamboanga del Sur', postalCode: '7000', latitude: 6.9214, longitude: 122.0790, rent: 4200 },
  { id: 'sample-mindanao-butuan', name: 'Butuan Riverside Rooms', barangay: 'Libertad', city: 'Butuan City', province: 'Agusan del Norte', postalCode: '8600', latitude: 8.9475, longitude: 125.5406, rent: 4000 },
  { id: 'sample-mindanao-iligan', name: 'Iligan Hillside Home', barangay: 'Pala-o', city: 'Iligan City', province: 'Lanao del Norte', postalCode: '9200', latitude: 8.2280, longitude: 124.2452, rent: 3800 },
  { id: 'sample-mindanao-cotabato', name: 'Cotabato Central Boarding', barangay: 'Rosary Heights', city: 'Cotabato City', province: 'Maguindanao del Norte', postalCode: '9600', latitude: 7.2047, longitude: 124.2310, rent: 3500 },
  { id: 'sample-mindanao-tagum', name: 'Tagum Garden Rooms', barangay: 'Magugpo East', city: 'Tagum City', province: 'Davao del Norte', postalCode: '8100', latitude: 7.4478, longitude: 125.8078, rent: 3900 },
  { id: 'sample-mindanao-dipolog', name: 'Dipolog Seaside Stay', barangay: 'Minaog', city: 'Dipolog City', province: 'Zamboanga del Norte', postalCode: '7100', latitude: 8.5880, longitude: 123.3409, rent: 3600 },
  { id: 'sample-mindanao-tandag', name: 'Tandag Bayview Boarding', barangay: 'Bag-ong Lungsod', city: 'Tandag City', province: 'Surigao del Sur', postalCode: '8300', latitude: 9.0789, longitude: 126.1986, rent: 3200 },
  { id: 'sample-mindanao-malaybalay', name: 'Malaybalay Pine Rooms', barangay: 'Sumpong', city: 'Malaybalay City', province: 'Bukidnon', postalCode: '8700', latitude: 8.1575, longitude: 125.1278, rent: 3400 },
  { id: 'sample-visayas-cebu', name: 'Cebu City Central Rooms', barangay: 'Lahug', city: 'Cebu City', province: 'Cebu', postalCode: '6000', latitude: 10.3157, longitude: 123.8854, rent: 6500 },
  { id: 'sample-visayas-iloilo', name: 'Iloilo Heritage Home', barangay: 'Jaro', city: 'Iloilo City', province: 'Iloilo', postalCode: '5000', latitude: 10.7202, longitude: 122.5621, rent: 5000 },
  { id: 'sample-visayas-bacolod', name: 'Bacolod Garden Boarding', barangay: 'Villamonte', city: 'Bacolod City', province: 'Negros Occidental', postalCode: '6100', latitude: 10.6765, longitude: 122.9509, rent: 4300 },
  { id: 'sample-visayas-tacloban', name: 'Tacloban City Rooms', barangay: 'Downtown', city: 'Tacloban City', province: 'Leyte', postalCode: '6500', latitude: 11.2440, longitude: 125.0030, rent: 4000 },
  { id: 'sample-luzon-manila', name: 'Manila University Boarding', barangay: 'Sampaloc', city: 'Manila', province: 'Metro Manila', postalCode: '1008', latitude: 14.5995, longitude: 120.9842, rent: 7000 },
  { id: 'sample-luzon-baguio', name: 'Baguio Pine View Rooms', barangay: 'Aurora Hill', city: 'Baguio City', province: 'Benguet', postalCode: '2600', latitude: 16.4023, longitude: 120.5960, rent: 5200 },
  { id: 'sample-luzon-vigan', name: 'Vigan Heritage Boarding', barangay: 'Vigan City Proper', city: 'Vigan City', province: 'Ilocos Sur', postalCode: '2700', latitude: 17.5747, longitude: 120.3869, rent: 3800 },
  { id: 'sample-luzon-legazpi', name: 'Legazpi Mayon View Rooms', barangay: 'Old Albay District', city: 'Legazpi City', province: 'Albay', postalCode: '4500', latitude: 13.1391, longitude: 123.7438, rent: 4200 },
  { id: 'sample-luzon-quezon', name: 'Quezon City Study House', barangay: 'Diliman', city: 'Quezon City', province: 'Metro Manila', postalCode: '1101', latitude: 14.6760, longitude: 121.0437, rent: 6800 },
] satisfies (Pick<MarketListing, 'id' | 'name' | 'barangay' | 'city' | 'province' | 'postalCode' | 'latitude' | 'longitude'> & { rent: number })[]

const syntheticListings: MarketListing[] = syntheticPropertyLocations.map((location, index) => ({
  ...location,
  imageUrl: `/demo-properties/property-${(index % 10) + 1}.jpg`,
  address: 'Sample neighborhood location',
  owner: 'Synthetic Sample Owner',
  description: `Fictional sample boarding house in ${location.city}, added for renter map preview.`,
  amenities: ['Free Wi-Fi', 'Study area'],
  curfew: 'No curfew',
  genderPolicy: 'All genders',
  rooms: [{ name: `${location.name} · Sample Room`, roomNumber: '01', bedCount: 1, roomType: 'single', roomStyle: 'standard', bathroomAccess: 'shared', rent: location.rent, amenities: ['Free Wi-Fi'], imageUrl: demoRoomPhotos[0] }],
  isExample: true,
  isOwnerProperty: false,
}))

function loadDashboardData(): DashboardData {
  return {
    tenants: initialTenants,
    rooms: initialRooms,
    expenses: initialExpenses,
    location: initialLocation,
    propertyAmenities: ['CCTV', 'Free Wi-Fi', 'Laundry area', 'Kitchen access'],
    curfew: '10:00 PM',
    genderPolicy: 'All genders',
    requests: [],
    conversations: [],
    payments: [],
    demoReceipts: [],
  }
}

const navItems: { label: string; icon: IconName }[] = [
  { label: 'Dashboard', icon: 'grid' },
  { label: 'My Property', icon: 'building' },
  { label: 'Rooms', icon: 'door' },
  { label: 'Tenants', icon: 'users' },
  { label: 'Payments', icon: 'receipt' },
  { label: 'Expenses', icon: 'chart' },
  { label: 'Financial Overview', icon: 'chart' },
  { label: 'Vacancies', icon: 'door' },
  { label: 'Listings', icon: 'map' },
  { label: 'Reports', icon: 'download' },
  { label: 'Notifications', icon: 'bell' },
]

const ownerNavItems: { label: string; icon: IconName }[] = [
  ...navItems,
  { label: 'Property location', icon: 'map' },
  { label: 'Stay requests', icon: 'clock' },
  { label: 'Messages', icon: 'message' },
]
const renterNavItems: { label: string; icon: IconName }[] = [
  { label: 'Find a room', icon: 'search' },
  { label: 'My requests', icon: 'clock' },
  { label: 'My stay', icon: 'door' },
  { label: 'My payments', icon: 'wallet' },
  { label: 'Messages', icon: 'message' },
]

const previewNavFeatures: Partial<Record<string, OwnerPlanFeature>> = {
  Expenses: 'expenses',
  'Financial Overview': 'financial_overview',
  Reports: 'reports',
  Vacancies: 'vacancy_insights',
}

function PreviewPlanGate({ feature, plan, onViewPlans }: { feature: OwnerPlanFeature; plan: OwnerPlanCode; onViewPlans: () => void }) {
  const requiredPlan = minimumPlanForFeature(feature)
  return <section className="panel preview-plan-gate" aria-labelledby="preview-plan-gate-title">
    <span className="preview-plan-gate-icon" aria-hidden="true"><Icon name="sparkles" size={22} /></span>
    <span className="detail-eyebrow">{ownerPlanNames[requiredPlan].toUpperCase()} FEATURE</span>
    <h1 id="preview-plan-gate-title">Included with {ownerPlanNames[requiredPlan]}</h1>
    <p>This sample workspace is using the {ownerPlanNames[plan]} plan. Compare plans to preview this feature.</p>
    <button className="button button-primary" type="button" onClick={onViewPlans}>Compare plans</button>
  </section>
}

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    building: <><path d="M3 21h18" /><path d="M5 21V5l7-3 7 3v16" /><path d="M9 8h.01M15 8h.01M9 12h.01M15 12h.01M10 21v-4h4v4" /></>,
    door: <><path d="M4 21h16" /><path d="M6 21V5.8a1.8 1.8 0 0 1 1.4-1.76l8-1.78A1.3 1.3 0 0 1 17 3.53V21" /><path d="M13.5 12h.01" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    receipt: <><path d="M4 2v20l3-2 3 2 3-2 3 2 4-2V2l-4 2-3-2-3 2-3-2-3 2Z" /><path d="M8 9h8M8 13h6" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-5 5" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z" transform="translate(-1 -1)" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    'arrow-up': <><path d="M7 17 17 7M7 7h10v10" /></>,
    'arrow-down': <><path d="m7 7 10 10M17 7v10H7" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    dots: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    sparkles: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14ZM5 2l.8 2.2L8 5l-2.2.8L5 8l-.8-2.2L2 5l2.2-.8L5 2Z" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15M15 6v15" /></>,
    message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18M16 14h2" /><path d="M7 5V3h11" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  }

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function formatPeso(amount: number) {
  return `₱${amount.toLocaleString('en-PH')}`
}

function formatDisplayDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  })
}

function sampleDate(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

function currentMonthLabel() {
  return new Date().toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })
}

function currentDayLabel() {
  return new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()
}

function currentGreeting() {
  return 'Welcome'
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return (
    <section className="welcome-row page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p className="welcome-copy">{description}</p>
      </div>
      {action && <div className="header-buttons">{action}</div>}
    </section>
  )
}

function currentMessageTime() {
  return new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
}

function currentRequestDate() {
  return new Date().toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function currentPaymentPeriod() {
  return new Date().toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })
}

function nextRentDueDate() {
  const date = new Date()
  date.setMonth(date.getMonth() + 1)
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

function localDate() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function currentMonthStart() {
  return `${localDate().slice(0, 7)}-01`
}

function isGenderPolicy(value: string): value is GenderPolicy {
  return value === 'All genders'
    || value === 'Men only'
    || value === 'Women only'
    || value === 'Separate rooms for men and women'
}

function ConnectedOwnerDashboard({ planCode }: { planCode: OwnerPlanCode }) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [properties, setProperties] = useState<PropertyOption[]>([])
  const [selectedPropertyId, setSelectedPropertyId] = useState('')
  const [recentPayments, setRecentPayments] = useState<RecentPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [summaryResult, propertyResult, paymentResult] = await Promise.all([
        getSummary(currentMonthStart(), localDate(), selectedPropertyId || undefined),
        listFinanceProperties(),
        listRecentPayments(selectedPropertyId || undefined),
      ])
      setSummary(summaryResult)
      setProperties(propertyResult.items)
      setRecentPayments(paymentResult.items)
      setSelectedPropertyId((current) => current && propertyResult.items.some((property) => property.id === current) ? current : propertyResult.items[0]?.id ?? '')
    } catch (loadError) {
      setError(formatUserError(loadError, 'Could not load your dashboard. Please try again.'))
    } finally {
      setLoading(false)
    }
  }, [selectedPropertyId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadDashboard(), 0)
    const refresh = () => { void loadDashboard() }
    window.addEventListener('boardly:owner-data-changed', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('boardly:owner-data-changed', refresh)
    }
  }, [loadDashboard])

  if (loading) {
    return <section className="panel" aria-live="polite"><strong>Loading your dashboard…</strong><p>Getting your current property and financial records.</p></section>
  }

  if (error) {
    return <section className="panel" role="alert"><strong>Dashboard unavailable</strong><p>{error}</p><button className="button button-primary" type="button" onClick={() => void loadDashboard()}>Try again</button></section>
  }

  const selectedProperty = properties.find((property) => property.id === selectedPropertyId) ?? properties[0]
  const rooms = selectedProperty?.rooms ?? []
  const occupiedRooms = summary?.rooms.occupied ?? rooms.filter((room) => room.status === 'occupied').length
  const totalRooms = summary?.rooms.total ?? rooms.length
  const occupancy = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0
  const money = (value: string | null | undefined) => formatPeso(Number(value ?? 0))

  return <section aria-labelledby="connected-dashboard-title">
    <div className="welcome-row page-heading">
      <div>
        <div className="eyebrow">OWNER OVERVIEW · {summary?.period.from} TO {summary?.period.to}</div>
        <h1 id="connected-dashboard-title">Your real dashboard</h1>
        <p className="welcome-copy">These figures come from your authenticated Boardly records.</p>
      </div>
      <div className="header-buttons"><label className="connected-dashboard-property-select">Property<select aria-label="Dashboard property" value={selectedPropertyId} onChange={(event) => setSelectedPropertyId(event.target.value)} disabled={properties.length === 0}><option value="">All properties</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label><button className="button button-secondary" type="button" onClick={() => void loadDashboard()}>Refresh data</button></div>
    </div>

    <section className="stats-grid" aria-label="Live property summary">
      <article className="stat-card"><div className="stat-heading"><span>Occupancy</span><span className="stat-icon icon-lilac"><Icon name="door" size={17} /></span></div><div className="stat-value">{occupancy}<span className="stat-unit">%</span></div><div className="stat-foot"><span>{occupiedRooms} occupied</span><span className="stat-foot-end">{totalRooms} total rooms</span></div></article>
      <article className="stat-card"><div className="stat-heading"><span>Rent received</span><span className="stat-icon icon-green"><Icon name="receipt" size={17} /></span></div><div className="stat-value money">{money(summary?.rent_received_net)}</div><div className="stat-foot"><span>Cash basis</span><span className="stat-foot-end">This period</span></div></article>
      {planCode !== 'free' && <><article className="stat-card"><div className="stat-heading"><span>Outstanding</span><span className="stat-icon icon-amber"><Icon name="clock" size={17} /></span></div><div className="stat-value money">{money(summary?.outstanding_as_of_end)}</div><div className="stat-foot"><span>{money(summary?.overdue_as_of_end)} overdue</span></div></article>
      <article className="stat-card"><div className="stat-heading"><span>Net cash result</span><span className="stat-icon icon-green"><Icon name="chart" size={17} /></span></div><div className="stat-value money">{money(summary?.net_cash_result)}</div><div className="stat-foot"><span>{money(summary?.expenses_paid)} expenses</span><span className="stat-foot-end">This period</span></div></article></>}
    </section>

    <div className="connected-dashboard-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Your properties</h2><p>Properties and rooms saved to your account.</p></div><span className="request-status status-accepted">{properties.length} {properties.length === 1 ? 'property' : 'properties'}</span></div>
        {properties.length === 0 ? <div className="empty-state"><strong>No properties yet</strong><p>Use the property setup section below to create your first property.</p></div> : <div className="connected-property-list">{properties.map((property) => { const propertyRooms = property.rooms ?? []; const propertyOccupied = propertyRooms.filter((room) => room.status === 'occupied').length; return <article className="connected-property-card" key={property.id}><div><strong>{property.name}</strong><p>{propertyRooms.length} {propertyRooms.length === 1 ? 'room' : 'rooms'} · {propertyOccupied} occupied</p></div><span>{propertyRooms.length - propertyOccupied} available</span></article> })}</div>}
      </section>
      {planCode !== 'free' && <section className="panel"><div className="panel-heading"><div><h2>Financial snapshot</h2><p>Deterministic backend totals for the selected property and period.</p></div></div><dl className="connected-financial-list"><div><dt>Rent charges due</dt><dd>{money(summary?.rent_charges_due)}</dd></div><div><dt>Other income</dt><dd>{money(summary?.other_income_received)}</dd></div><div><dt>Expenses paid</dt><dd>{money(summary?.expenses_paid)}</dd></div><div><dt>Calculation basis</dt><dd>{summary?.basis ?? 'Cash'}</dd></div></dl></section>}
      <section className="panel"><div className="panel-heading"><div><h2>Recent rent payments</h2><p>Owner-recorded payments for the selected property.</p></div></div>{recentPayments.length === 0 ? <div className="empty-state"><strong>No recorded payments yet</strong><p>Payments will appear here after a rent receipt is recorded.</p></div> : <div className="connected-payment-list">{recentPayments.map((payment) => <article key={payment.id} className="connected-payment-row"><div><strong>{payment.tenant_name}</strong><p>{payment.room_name} Â· received {payment.received_date}</p></div><strong>{money(payment.net_amount)}</strong></article>)}</div>}</section>
    </div>
  </section>
}

function BasicOwnerDashboard({ rooms, tenants, onNavigate }: { rooms: Room[]; tenants: Tenant[]; onNavigate: (section: string) => void }) {
  const occupied = rooms.filter((room) => room.status === 'Occupied').length
  const collected = tenants.filter((tenant) => tenant.status === 'Paid').reduce((total, tenant) => total + tenant.amount, 0)
  return <section aria-labelledby="basic-owner-dashboard-title">
    <div className="welcome-row page-heading"><div><span className="eyebrow">FREE PLAN OVERVIEW</span><h1 id="basic-owner-dashboard-title">Your boarding house at a glance</h1><p className="welcome-copy">A simple view of your rooms, tenants, and recorded rent.</p></div></div>
    <section className="stats-grid basic-owner-stats" aria-label="Basic property summary">
      <article className="stat-card"><div className="stat-heading"><span>Room occupancy</span><span className="stat-icon icon-lilac"><Icon name="door" size={17} /></span></div><div className="stat-value">{rooms.length ? Math.round(occupied / rooms.length * 100) : 0}<span className="stat-unit">%</span></div><div className="stat-foot">{occupied} occupied · {rooms.length} total rooms</div></article>
      <article className="stat-card"><div className="stat-heading"><span>Rent recorded</span><span className="stat-icon icon-green"><Icon name="receipt" size={17} /></span></div><div className="stat-value money">{formatPeso(collected)}</div><div className="stat-foot">From your tenant records</div></article>
      <article className="stat-card"><div className="stat-heading"><span>Tenant records</span><span className="stat-icon icon-blue"><Icon name="users" size={17} /></span></div><div className="stat-value">{tenants.length}</div><div className="stat-foot">Across your rooms</div></article>
    </section>
    <div className="connected-dashboard-grid basic-owner-dashboard-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Rooms</h2><p>Occupancy status for your Free plan allowance.</p></div><button className="text-link" type="button" onClick={() => onNavigate('Rooms')}>Manage rooms →</button></div><div className="connected-property-list">{rooms.map((room) => <article className="connected-property-card" key={room.name}><div><strong>{room.name}</strong><p>Room {room.room_number} · {room.type}</p></div><span>{room.status}</span></article>)}</div><p className="basic-plan-note">Free includes one property and up to five rooms.</p></section>
      <section className="panel"><div className="panel-heading"><div><h2>Recent rent status</h2><p>Basic rent tracking from your tenant records.</p></div><button className="text-link" type="button" onClick={() => onNavigate('Payments')}>View payments →</button></div>{tenants.length ? <div className="connected-payment-list">{tenants.slice(0, 5).map((tenant) => <article key={tenant.name} className="connected-payment-row"><div><strong>{tenant.name}</strong><p>{tenant.room}</p></div><span className={`basic-payment-status${tenant.status === 'Paid' ? ' is-paid' : ''}`}>{tenant.status === 'Paid' ? 'Recorded' : 'Not recorded'}</span></article>)}</div> : <p className="reports-empty-copy">Add a tenant to start tracking rent.</p>}<button className="button button-secondary" type="button" onClick={() => onNavigate('Tenants')}>Manage tenants</button></section>
    </div>
  </section>
}

type ConnectedRenterRequest = {
  id: string
  property_id: string
  room_id: string
  renter_name: string
  renter_phone: string
  message: string | null
  property_name: string
  room_name: string
  monthly_rent: string
  status: string
  owner_response: string | null
  created_at: string
  moved_in_at: string | null
  assignment_id: string | null
}

type RenterTenancy = {
  assignment_id: string
  property_name: string
  room_name: string
  room_number: string | null
  start_date: string
  agreed_rent: string
  presence_status: 'unknown' | 'at_property' | 'away' | 'at_home'
  presence_notice_acknowledged: boolean
  charges: Array<{
    period: string
    due_date: string
    amount: string
    paid_amount: string
    outstanding_balance: string
    status: string
    void_reason: string | null
    receipts: Array<{
      amount: string
      received_date: string
      remaining_applied_amount: string
      reversals: Array<{ amount: string; reason: string; reversed_at: string }>
    }>
  }>
}

function AuthenticatedRenterWorkspace({ session, onLogout, onClosureConfirmed }: { session: AuthResponse; onLogout: () => void; onClosureConfirmed: (requestId: string) => void }) {
  const [listings, setListings] = useState<PublicListing[]>([])
  const [requests, setRequests] = useState<ConnectedRenterRequest[]>([])
  const [tenancies, setTenancies] = useState<RenterTenancy[]>([])
  const [presenceDrafts, setPresenceDrafts] = useState<Record<string, RenterTenancy['presence_status']>>({})
  const [presenceAcknowledgments, setPresenceAcknowledgments] = useState<Record<string, boolean>>({})
  const [selectedPropertyId, setSelectedPropertyId] = useState('')
  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [renterName, setRenterName] = useState('')
  const [renterPhone, setRenterPhone] = useState('')
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const selectedProperty = listings.find((item) => item.id === selectedPropertyId) ?? listings[0]
  const selectedRoom = selectedProperty?.rooms.find((room) => room.id === selectedRoomId) ?? selectedProperty?.rooms[0]

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [listingResult, requestResult] = await Promise.all([
        fetchPublicListings(),
        authRequest<{ items: ConnectedRenterRequest[] }>('/api/v1/renter/stay-requests'),
      ])
      const tenancyResult = await authRequest<{ items: RenterTenancy[] }>('/api/v1/renter/tenancy')
      setListings(listingResult)
      setRequests(requestResult.items)
      setTenancies(tenancyResult.items)
      setPresenceDrafts(Object.fromEntries(tenancyResult.items.map((item) => [item.assignment_id, item.presence_status])))
      setSelectedPropertyId((current) => current || listingResult[0]?.id || '')
      setSelectedRoomId((current) => current || listingResult[0]?.rooms[0]?.id || '')
    } catch (loadError) {
      setError(formatUserError(loadError, 'Could not load the renter workspace. Please try again.'))
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshRenterStatus = useCallback(async () => {
    try {
      const [requestResult, tenancyResult] = await Promise.all([
        authRequest<{ items: ConnectedRenterRequest[] }>('/api/v1/renter/stay-requests'),
        authRequest<{ items: RenterTenancy[] }>('/api/v1/renter/tenancy'),
      ])
      setRequests(requestResult.items)
      setTenancies(tenancyResult.items)
      setPresenceDrafts(Object.fromEntries(tenancyResult.items.map((item) => [item.assignment_id, item.presence_status])))
    } catch (refreshError) {
      setError(formatUserError(refreshError, 'Could not refresh your request status. Please try again.'))
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const timer = window.setInterval(() => { void refreshRenterStatus() }, 30000)
    window.addEventListener('focus', refreshRenterStatus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshRenterStatus)
    }
  }, [refreshRenterStatus])

  const handleLogout = async () => {
    try {
      await logoutSession()
      onLogout()
    } catch (logoutError) {
      setError(formatUserError(logoutError, 'Unable to sign out. Please try again.'))
    }
  }

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNotice('')
    setError('')
    if (!selectedProperty || !selectedRoom) return
    try {
      await authRequest('/api/v1/public/stay-requests', {
        method: 'POST',
        body: JSON.stringify({
          property_id: selectedProperty.id,
          room_id: selectedRoom.id,
          renter_name: renterName,
          renter_phone: renterPhone,
          message,
        }),
      })
      setNotice('Stay request sent. The owner will review it from their workspace.')
      setMessage('')
      await load()
    } catch (requestError) {
      setError(formatUserError(requestError, 'Could not send your stay request. Please try again.'))
    }
  }

  const savePresence = async (tenancy: RenterTenancy) => {
    setError('')
    setNotice('')
    try {
      await authRequest(`/api/v1/renter/assignments/${tenancy.assignment_id}/presence`, {
        method: 'PATCH',
        body: JSON.stringify({
          presence_status: presenceDrafts[tenancy.assignment_id] ?? tenancy.presence_status,
          acknowledge_presence_notice: presenceAcknowledgments[tenancy.assignment_id] === true,
        }),
      })
      setNotice('Your presence was shared with the owner.')
      await load()
    } catch (presenceError) {
      setError(formatUserError(presenceError, 'Could not update your presence. Please try again.'))
    }
  }

  return <div className="connected-renter-shell">
    <header className="connected-renter-header"><div className="connected-renter-brand-heading"><img src={boardlyLogo} alt="Boardly" /><span className="eyebrow">AUTHENTICATED RENTER WORKSPACE</span><h1>Find your next room</h1><p>Signed in as {session.email}. Submit requests using live available listings.</p></div><details className="connected-owner-account-menu renter-account-menu"><summary><span className="avatar owner-avatar">{session.email.slice(0, 2).toUpperCase()}</span><span className="connected-owner-account-copy"><strong>Profile</strong><small>{session.email}</small></span><Icon name="chevron" size={15} /></summary><div className="connected-owner-account-dropdown"><button type="button" onClick={(event) => { window.scrollTo({ top: 0, behavior: 'smooth' }); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="users" size={16} />Profile</button><button type="button" onClick={(event) => { document.querySelector('.account-privacy-controls')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="settings" size={16} />Settings</button><div className="connected-owner-menu-divider" /><button className="is-logout" type="button" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); void handleLogout() }}><span aria-hidden="true">↪</span>Log out</button></div></details></header>
    {error && <p role="alert" className="connected-owner-alert">{error}</p>}
    {notice && <p role="status" className="storage-notice">{notice}</p>}
    {loading ? <p role="status">Loading available rooms…</p> : <div className="connected-renter-grid">
      <section className="panel"><h2>Request a room</h2><form className="connected-renter-form" onSubmit={(event) => void submitRequest(event)}>
        <label>Property<select value={selectedProperty?.id ?? ''} onChange={(event) => { setSelectedPropertyId(event.target.value); setSelectedRoomId('') }} required><option value="">Select a property</option>{listings.map((listing) => <option key={listing.id} value={listing.id}>{listing.name}</option>)}</select></label>
        <label>Available room<select value={selectedRoom?.id ?? ''} onChange={(event) => setSelectedRoomId(event.target.value)} required><option value="">Select a room</option>{(selectedProperty?.rooms ?? []).map((room) => <option key={room.id} value={room.id}>{room.room_number ? `Room ${room.room_number} · ` : ''}{room.name} · {room.bed_count ? (room.bed_count === 1 ? 'Single occupancy' : `${room.bed_count}-bed shared room`) : 'Room type unavailable'} · {room.bathroom_access === 'private' ? 'Private bathroom' : 'Shared bathroom'} · ₱{Number(room.monthly_rent).toLocaleString('en-PH')}</option>)}</select></label>
        <label>Your name<input value={renterName} onChange={(event) => setRenterName(event.target.value)} required maxLength={200} /></label>
        <label>Phone number<input value={renterPhone} onChange={(event) => setRenterPhone(event.target.value)} placeholder="+639171234567" required /></label>
        <label>Message (optional)<textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={2000} rows={4} /></label>
        <button className="button button-primary" type="submit" disabled={!selectedRoom}>Send stay request</button>
      </form></section>
      <section className="panel"><div className="panel-heading"><h2>My requests</h2><button className="button button-secondary" type="button" onClick={() => void refreshRenterStatus()}>Refresh</button></div>{requests.length === 0 ? <p>No stay requests yet.</p> : <div className="connected-renter-requests">{requests.map((request) => <article key={request.id}><strong>{request.property_name} · {request.room_name}</strong><span>{request.status}{request.moved_in_at ? ' · Move-in confirmed' : ''}</span>{request.owner_response && <p>{request.owner_response}</p>}</article>)}</div>}</section>
    </div>}
    <section className="panel renter-tenancy-panel"><h2>My tenancy</h2>{tenancies.length === 0 ? <p>When the owner confirms your move-in, your room and payment history will appear here.</p> : tenancies.map((tenancy) => <article className="renter-tenancy-card" key={tenancy.assignment_id}>
      <h3>{tenancy.property_name} · {tenancy.room_number ? `Room ${tenancy.room_number}` : tenancy.room_name}</h3>
      <p>Assigned since {tenancy.start_date} · Monthly rent ₱{Number(tenancy.agreed_rent).toLocaleString('en-PH')}</p>
      <div className="presence-editor"><strong>Your presence</strong><p>This is a status you choose to share with your boarding-house owner. Boardly does not track your location.</p>
        <div className="presence-choice-group" role="group" aria-label="Choose your presence">
          {([['at_property', 'At boarding house'], ['away', 'Away'], ['at_home', 'At home']] as const).map(([value, label]) => <button className={`presence-choice${(presenceDrafts[tenancy.assignment_id] ?? tenancy.presence_status) === value ? ' selected' : ''}`} type="button" key={value} aria-pressed={(presenceDrafts[tenancy.assignment_id] ?? tenancy.presence_status) === value} onClick={() => setPresenceDrafts((current) => ({ ...current, [tenancy.assignment_id]: value }))}>{label}</button>)}
        </div>
        {!tenancy.presence_notice_acknowledged && <label><input type="checkbox" checked={presenceAcknowledgments[tenancy.assignment_id] === true} onChange={(event) => setPresenceAcknowledgments((current) => ({ ...current, [tenancy.assignment_id]: event.target.checked }))} /> I understand this status is shared with my boarding-house owner.</label>}
        {(presenceDrafts[tenancy.assignment_id] !== tenancy.presence_status || !tenancy.presence_notice_acknowledged) && <button className="button button-primary" type="button" disabled={(presenceDrafts[tenancy.assignment_id] ?? tenancy.presence_status) === 'unknown' || (!tenancy.presence_notice_acknowledged && !presenceAcknowledgments[tenancy.assignment_id])} onClick={() => void savePresence(tenancy)}>Save presence</button>}
      </div>
      <h4>Rent payment history</h4>{tenancy.charges.length === 0 ? <p>No rent charges have been recorded.</p> : <div className="connected-renter-requests">{tenancy.charges.map((charge) => <article key={`${tenancy.assignment_id}-${charge.period}-${charge.due_date}`}><strong>{charge.period} · ₱{Number(charge.amount).toLocaleString('en-PH')}</strong><span>{charge.status === 'void' ? 'Voided' : `Due ${charge.due_date} · Recorded paid ₱${Number(charge.paid_amount).toLocaleString('en-PH')} · Balance ₱${Number(charge.outstanding_balance).toLocaleString('en-PH')}`}</span>{charge.void_reason && <p>Void reason: {charge.void_reason}</p>}{charge.receipts.map((receipt, index) => <div key={`${receipt.received_date}-${index}`}><p>Owner-recorded payment: ₱{Number(receipt.amount).toLocaleString('en-PH')} · {receipt.received_date} · applied ₱{Number(receipt.remaining_applied_amount).toLocaleString('en-PH')}</p>{receipt.reversals.map((reversal, reversalIndex) => <p key={`${reversal.reversed_at}-${reversalIndex}`}>Reversed ₱{Number(reversal.amount).toLocaleString('en-PH')}: {reversal.reason}</p>)}</div>)}</article>)}</div>}
      <p className="auth-demo-disclaimer">Payment entries reflect records entered by the owner; they are not electronic payment verification.</p>
    </article>)}</section>
    <div id="renter-account-controls"><AccountPrivacyControls onClosureConfirmed={onClosureConfirmed} /></div>
    <p className="auth-demo-disclaimer">Only your requests are visible here. Owners can see requests for their own properties only.</p>
  </div>
}

function OwnerStayRequests() {
  const [requests, setRequests] = useState<ConnectedRenterRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [moveInDrafts, setMoveInDrafts] = useState<Record<string, { start_date: string; agreed_rent: string; privacy_notice_communicated: boolean }>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await authRequest<{ items: ConnectedRenterRequest[] }>('/api/v1/owner/stay-requests')
      setRequests(result.items)
    } catch (loadError) {
      setError(formatUserError(loadError, 'Could not load stay requests. Please try again.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const refresh = () => { void load() }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [load])

  const decide = async (request: ConnectedRenterRequest, decision: 'accept' | 'decline') => {
    setError('')
    setNotice('')
    try {
      await authRequest(`/api/v1/owner/stay-requests/${request.id}/${decision}`, {
        method: 'POST',
        body: JSON.stringify({ owner_response: decision === 'accept' ? 'Your stay request was approved.' : 'The owner declined this request.' }),
      })
      setNotice(`Stay request ${decision === 'accept' ? 'accepted' : 'declined'}.`)
      await load()
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (actionError) {
      setError(formatUserError(actionError, 'Could not update this stay request. Please try again.'))
    }
  }

  const confirmMoveIn = async (request: ConnectedRenterRequest) => {
    const draft = moveInDrafts[request.id]
    if (!draft?.privacy_notice_communicated) return
    setError('')
    setNotice('')
    try {
      await authRequest(`/api/v1/owner/stay-requests/${request.id}/move-in`, {
        method: 'POST',
        body: JSON.stringify({ ...draft, agreed_rent: draft.agreed_rent }),
      })
      setNotice(`Move-in confirmed for ${request.renter_name}. Their renter account is linked to the active tenancy.`)
      await load()
      window.dispatchEvent(new Event('boardly:owner-data-changed'))
    } catch (actionError) {
      setError(formatUserError(actionError, 'Could not confirm move-in. Please refresh and try again.'))
    }
  }

  return <section className="panel connected-owner-requests">
    <div className="page-heading"><div><span className="eyebrow">RENTER INQUIRIES</span><h1>Stay requests</h1><p className="welcome-copy">Review requests for rooms in your properties. Only your property requests appear here.</p></div><button className="button button-secondary" type="button" onClick={() => void load()}>Refresh</button></div>
    {error && <p role="alert" className="connected-owner-alert">{error}</p>}
    {notice && <p role="status" className="storage-notice">{notice}</p>}
    {loading ? <p role="status">Loading stay requests…</p> : requests.length === 0 ? <p>No renter stay requests yet.</p> : <div className="connected-owner-request-list">{requests.map((request) => {
      const draft = moveInDrafts[request.id] ?? { start_date: localDate(), agreed_rent: request.monthly_rent, privacy_notice_communicated: false }
      return <article key={request.id}><div><strong>{request.property_name} · {request.room_name}</strong><p>{request.renter_name} · {request.renter_phone}</p>{request.message && <p>{request.message}</p>}<span>{request.status}{request.moved_in_at ? ' · Move-in confirmed' : ''}</span></div>{request.status === 'pending' && <div className="connected-owner-request-actions"><button className="button button-primary" type="button" onClick={() => void decide(request, 'accept')}>Accept</button><button className="button button-secondary" type="button" onClick={() => void decide(request, 'decline')}>Decline</button></div>}{request.status === 'accepted' && !request.moved_in_at && <div className="owner-move-in-form"><label>Move-in date<input type="date" value={draft.start_date} max={localDate()} onChange={(event) => setMoveInDrafts((current) => ({ ...current, [request.id]: { ...draft, start_date: event.target.value } }))} /></label><label>Agreed monthly rent<input type="number" min="0.01" step="0.01" value={draft.agreed_rent} onChange={(event) => setMoveInDrafts((current) => ({ ...current, [request.id]: { ...draft, agreed_rent: event.target.value } }))} /></label><label><input type="checkbox" checked={draft.privacy_notice_communicated} onChange={(event) => setMoveInDrafts((current) => ({ ...current, [request.id]: { ...draft, privacy_notice_communicated: event.target.checked } }))} /> I communicated the tenant privacy notice.</label><button className="button button-primary" type="button" disabled={!draft.privacy_notice_communicated || !draft.start_date || !draft.agreed_rent} onClick={() => void confirmMoveIn(request)}>Confirm move-in</button></div>}</article>
    })}</div>}
  </section>
}

type ConnectedOwnerSection = 'Dashboard' | 'Properties & rooms' | 'Tenants' | 'Stay requests' | 'Finance' | 'Reports' | 'Verification' | 'Profile' | 'Settings'

function AppearanceSettings({
  appearance,
  savedAppearance,
  onChange,
  onSave,
  saveMessage,
}: {
  appearance: AppearancePreference
  savedAppearance: AppearancePreference
  onChange: (next: AppearancePreference) => void
  onSave: () => void
  saveMessage: string
}) {
  const dirty = appearance.backgroundColor !== savedAppearance.backgroundColor || appearance.accentColor !== savedAppearance.accentColor
  return <div className="appearance-settings">
    <div className="appearance-settings-intro"><span className="detail-eyebrow">YOUR WORKSPACE, YOUR COLORS</span><h2>Make Boardly feel like yours</h2><p>Choose a calm page background and matching accent palette. Your selection updates the workspace as you explore.</p></div>
    <div className="appearance-preset-grid" role="group" aria-label="Workspace color combinations">
      {appearancePresets.map((preset) => {
        const selected = appearance.backgroundColor === preset.backgroundColor && appearance.accentColor === preset.accentColor
        return <button key={preset.name} type="button" className={`appearance-preset${selected ? ' selected' : ''}`} aria-pressed={selected} onClick={() => onChange({ ...appearance, ...preset })}>
          <span className="appearance-preset-preview" style={{ background: `linear-gradient(145deg, ${preset.backgroundColor}, color-mix(in srgb, ${preset.backgroundColor} 72%, #28434c) 88%)` }}><i style={{ backgroundColor: preset.accentColor }} /><i style={{ backgroundColor: preset.accentColor, opacity: .35 }} /></span>
          <strong>{preset.name}</strong><small>Background + accent</small>
        </button>
      })}
    </div>
    <div className="appearance-settings-actions"><span>{saveMessage}</span><button className="button button-primary" type="button" disabled={!dirty} onClick={onSave}>Save appearance</button></div>
  </div>
}

function AuthenticatedOwnerWorkspace({
  session,
  onLogout,
  onClosureConfirmed,
  appearance,
  savedAppearance,
  onAppearanceChange,
  onAppearanceSave,
  appearanceSaveMessage,
}: {
  session: AuthResponse
  onLogout: () => void
  onClosureConfirmed: (requestId: string) => void
  appearance: AppearancePreference
  savedAppearance: AppearancePreference
  onAppearanceChange: (appearance: AppearancePreference) => void
  onAppearanceSave: () => void
  appearanceSaveMessage: string
}) {
  const [logoutError, setLogoutError] = useState('')
  const [activeSection, setActiveSection] = useState<ConnectedOwnerSection>('Dashboard')
  const [planCode, setPlanCode] = useState<OwnerPlanCode>('free')
  useEffect(() => {
    let active = true
    void authRequest<{ subscription: { plan_code: string } | null }>('/api/v1/owner/profile')
      .then((profile) => { if (active) setPlanCode(normalizeOwnerPlan(profile.subscription?.plan_code)) })
      .catch(() => { if (active) setPlanCode('free') })
    return () => { active = false }
  }, [])
  const handleLogout = async () => {
    setLogoutError('')
    try {
      await logoutSession()
      onLogout()
    } catch (error) {
      setLogoutError(formatUserError(error, 'Unable to sign out. Please try again.'))
    }
  }

  const accentTextColor = getReadableAccentText(appearance.accentColor)
  const navigation: { label: ConnectedOwnerSection; icon: IconName }[] = [
    { label: 'Dashboard', icon: 'grid' },
    { label: 'Properties & rooms', icon: 'building' },
    { label: 'Tenants', icon: 'users' },
    { label: 'Stay requests', icon: 'clock' },
    { label: 'Finance', icon: 'chart' },
    ...(planCode === 'free' ? [] : [{ label: 'Reports' as const, icon: 'receipt' as const }]),
    { label: 'Verification', icon: 'shield' },
  ]

  return <div
    className={`connected-owner-shell theme-${appearance.theme}`}
    style={{ '--boardly-accent': appearance.accentColor, '--boardly-accent-foreground': accentTextColor, '--connected-bg': appearance.backgroundColor } as CSSProperties}
  >
    <aside className="connected-owner-sidebar">
      <a className="connected-owner-brand" href="#connected-dashboard" onClick={() => setActiveSection('Dashboard')}><img src={boardlyLogo} alt="Boardly" /></a>
      <span className="connected-owner-label">OWNER WORKSPACE</span>
      <nav aria-label="Owner workspace navigation" className="connected-owner-nav">
        {navigation.map((item) => <button key={item.label} type="button" className={activeSection === item.label ? 'active' : ''} aria-current={activeSection === item.label ? 'page' : undefined} onClick={() => setActiveSection(item.label)}><Icon name={item.icon} size={17} /><span>{item.label}</span></button>)}
      </nav>
      <div className="connected-owner-sidebar-spacer" />
    </aside>
    <main className="connected-owner-main" id="connected-dashboard">
      <header className="connected-owner-header"><div><span className="eyebrow">AUTHENTICATED OWNER WORKSPACE</span><strong>Boardly owner workspace</strong><span className="connected-owner-section-title">{activeSection}</span></div><details className="connected-owner-account-menu"><summary><span className="avatar owner-avatar">{session.email.slice(0, 2).toUpperCase()}</span><span className="connected-owner-account-copy"><strong>{session.email}</strong><small>{ownerPlanNames[planCode]} plan · {session.is_verified ? 'Verified owner' : 'Owner account'}</small></span><Icon name="chevron" size={15} /></summary><div className="connected-owner-account-dropdown"><button type="button" onClick={(event) => { setActiveSection('Profile'); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="users" size={16} />Profile</button><button type="button" onClick={(event) => { setActiveSection('Settings'); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="settings" size={16} />Settings</button><div className="connected-owner-menu-divider" /><button className="is-logout" type="button" onClick={() => void handleLogout()}>Log out</button></div></details></header>
      {logoutError && <p role="alert" className="connected-owner-alert">{logoutError}</p>}
      {activeSection === 'Dashboard' && <ConnectedOwnerDashboard planCode={planCode} />}
      {activeSection === 'Properties & rooms' && <OwnerPropertySetup />}
      {activeSection === 'Tenants' && <TenantManagement />}
      {activeSection === 'Stay requests' && <OwnerStayRequests />}
      {activeSection === 'Finance' && <FinanceManagement planCode={planCode} />}
      {activeSection === 'Reports' && <ReportsManagement />}
      {activeSection === 'Verification' && <VerificationManagement />}
      {activeSection === 'Profile' && <OwnerProfile email={session.email} />}
      {activeSection === 'Settings' && <section className="connected-owner-settings panel">
        <div className="page-heading"><div><span className="eyebrow">WORKSPACE PREFERENCES</span><h1>Settings</h1><p className="welcome-copy">Manage the appearance of your authenticated owner workspace.</p></div></div>
        <AppearanceSettings appearance={appearance} savedAppearance={savedAppearance} onChange={onAppearanceChange} onSave={onAppearanceSave} saveMessage={appearanceSaveMessage} />
        <div className="connected-owner-setting-row"><div><strong>Account access</strong><p>Signed in as {session.email}. {session.is_verified ? 'Public owner features are available.' : 'Public owner features require verification.'}</p></div><button className="button button-secondary" type="button" onClick={() => void handleLogout()}>Log out</button></div>
        <AccountPrivacyControls onClosureConfirmed={onClosureConfirmed} />
      </section>}
    </main>
  </div>
}

function TypingText({ text, startDelay = 0 }: { text: string; startDelay?: number }) {
  const [displayedText, setDisplayedText] = useState('')
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayedText(text)
      return
    }
    setDisplayedText('')
    let index = 0
    let intervalId = 0
    const timeoutId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        index += 1
        setDisplayedText(text.slice(0, index))
        if (index >= text.length) window.clearInterval(intervalId)
      }, 22)
    }, startDelay)
    return () => {
      window.clearTimeout(timeoutId)
      window.clearInterval(intervalId)
    }
  }, [startDelay, text])

  return <span className={`renter-room-typing-text${displayedText.length < text.length ? ' is-typing' : ''}`}><span aria-hidden="true">{displayedText}</span><span className="sr-only">{text}</span></span>
}

function App() {
  const frontendMode = getFrontendMode()
  const [dashboardVisible, setDashboardVisible] = useState(false)
  const [authenticatedSession, setAuthenticatedSession] = useState<AuthResponse | null>(null)
  const [closureReceipt, setClosureReceipt] = useState<string | null>(null)
  const [activeNav, setActiveNav] = useState('Dashboard')
  const [previewPlan, setPreviewPlan] = useState<OwnerPlanCode>('free')
  const [dashboardData, setDashboardData] = useState(loadDashboardData)
  const [previewProperties, setPreviewProperties] = useState<PreviewProperty[]>(() => [{
    id: 'maple-house',
    name: 'Boardly Residence',
    address: dashboardData.location.address,
    barangay: dashboardData.location.barangay,
    city: dashboardData.location.city,
    province: dashboardData.location.province,
    postalCode: dashboardData.location.postalCode,
    amenities: dashboardData.propertyAmenities,
    curfew: dashboardData.curfew,
    genderPolicy: dashboardData.genderPolicy,
    rooms: dashboardData.rooms,
  }])
  const [selectedPreviewPropertyId, setSelectedPreviewPropertyId] = useState('maple-house')
  const [appMode, setAppMode] = useState<'owner' | 'renter'>('owner')
  const [appearance, setAppearance] = useState(loadAppearancePreference)
  const [savedAppearance, setSavedAppearance] = useState(loadAppearancePreference)
  const [appearanceSaveMessage, setAppearanceSaveMessage] = useState('')
  const [locationDraft, setLocationDraft] = useState(dashboardData.location)
  const [propertyAmenitiesDraft, setPropertyAmenitiesDraft] = useState(dashboardData.propertyAmenities)
  const [curfewDraft, setCurfewDraft] = useState(dashboardData.curfew)
  const [genderPolicyDraft, setGenderPolicyDraft] = useState<GenderPolicy>(dashboardData.genderPolicy)
  const [modal, setModal] = useState<ModalState>(null)
  const [modalError, setModalError] = useState('')
  const [demoPaymentDialog, setDemoPaymentDialog] = useState<{ request: StayRequest; receipt?: DemoPaymentReceipt } | null>(null)
  const [demoPaymentMethod, setDemoPaymentMethod] = useState<DemoPaymentReceipt['method']>('Cash')
  const [roomPhotoDraft, setRoomPhotoDraft] = useState<File | null>(null)
  const [roomPhotoDraftUrl, setRoomPhotoDraftUrl] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [locationSaveCelebration, setLocationSaveCelebration] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantDraft, setAssistantDraft] = useState('')
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([
    { id: 'welcome', role: 'assistant', text: 'Hi Jamie! I can help you get a quick read on Boardly Residence. What would you like to know?' },
  ])
  const showNotice = Boolean(notice)
    && !notice.toLowerCase().includes('switched to the')
    && !(appMode === 'renter' && notice.toLowerCase().includes('preview opened'))
  const [tenantSearch, setTenantSearch] = useState('')
  const [roomFilter, setRoomFilter] = useState('All rooms')
  const [expandedRoomName, setExpandedRoomName] = useState<string | null>(null)
  const [roomViewClosing, setRoomViewClosing] = useState(false)
  const [focusedRoomEditing, setFocusedRoomEditing] = useState(false)
  const [paymentFilter, setPaymentFilter] = useState('All payments')
  const [expenseFilter, setExpenseFilter] = useState('All categories')
  const [listingSearch, setListingSearch] = useState('')
  const [selectedListingId, setSelectedListingId] = useState('')
  const [renterName, setRenterName] = useState('Taylor Santos')
  const [activeConversationId, setActiveConversationId] = useState('')
  const [messageDraft, setMessageDraft] = useState('')
  const [requestRoom, setRequestRoom] = useState('')
  const [focusedRenterRoom, setFocusedRenterRoom] = useState<FocusedRenterRoom | null>(null)
  const [requestMessage, setRequestMessage] = useState('')
  const [maxBudget, setMaxBudget] = useState('')
  const [desiredRoomType, setDesiredRoomType] = useState('Any type')
  const [preferredGenderPolicy, setPreferredGenderPolicy] = useState('Any policy')
  const [latestCurfew, setLatestCurfew] = useState('Any curfew')
  const [requiredAmenities, setRequiredAmenities] = useState<string[]>([])
  const [financialPeriod, setFinancialPeriod] = useState('This Month')
  const [notificationRead, setNotificationRead] = useState(false)
  const [publicListings, setPublicListings] = useState<MarketListing[]>([])
  const [publicListingsLoading, setPublicListingsLoading] = useState(false)
  const [publicListingsError, setPublicListingsError] = useState('')
  const accentTextColor = getReadableAccentText(appearance.accentColor)

  useEffect(() => {
    if (!demoPaymentDialog) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDemoPaymentDialog(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [demoPaymentDialog])

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motionQuery.matches) return

    const revealObserver = 'IntersectionObserver' in window
      ? new IntersectionObserver((entries, observer) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return
            entry.target.classList.add('is-revealed')
            observer.unobserve(entry.target)
          })
        }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' })
      : null

    const observePageContent = () => {
      if (!revealObserver) return
      document.querySelectorAll<HTMLElement>('.page-motion .panel, .page-motion .stat-card, .page-motion .room-card, .page-motion .listing-card, .connected-owner-main > .panel, .connected-owner-main > .stats-grid, .connected-owner-main > .reports-grid, .connected-owner-main > .finance-card, .connected-owner-main > .owner-profile-content').forEach((element) => {
        if (element.classList.contains('is-revealed') || element.classList.contains('reveal-pending')) return
        element.classList.add('reveal-pending')
        revealObserver.observe(element)
      })
    }
    observePageContent()
    const contentObserver = new MutationObserver(observePageContent)
    contentObserver.observe(document.body, { childList: true, subtree: true })

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
      document.documentElement.style.setProperty('--cursor-x', `${event.clientX}px`)
      document.documentElement.style.setProperty('--cursor-y', `${event.clientY}px`)
      const target = event.target instanceof Element ? event.target : null
      const appSurface = target?.closest<HTMLElement>('.app-shell, .connected-owner-shell')
      if (appSurface) {
        appSurface.style.setProperty('--spot-x', `${event.clientX - appSurface.getBoundingClientRect().left}px`)
        appSurface.style.setProperty('--spot-y', `${event.clientY - appSurface.getBoundingClientRect().top}px`)
      }

      const button = target?.closest<HTMLElement>('.button, .nav-link, .connected-owner-nav button')
      if (button && !button.matches(':disabled')) {
        const bounds = button.getBoundingClientRect()
        const x = (event.clientX - bounds.left) / bounds.width - 0.5
        const y = (event.clientY - bounds.top) / bounds.height - 0.5
        button.style.translate = `${(x * 5).toFixed(1)}px ${(y * 4).toFixed(1)}px`
      }

      const card = target?.closest<HTMLElement>('.stat-card, .panel, .room-card, .listing-card')
      if (card && !card.closest('.property-map, .leaflet-container')) {
        const bounds = card.getBoundingClientRect()
        const x = (event.clientX - bounds.left) / bounds.width - 0.5
        const y = (event.clientY - bounds.top) / bounds.height - 0.5
        card.style.rotate = `${(-y * 2.2).toFixed(2)}deg ${(x * 2.2).toFixed(2)}deg 0`
      }
    }
    const handlePointerOut = (event: PointerEvent) => {
      if (!(event.target instanceof HTMLElement)) return
      const target = event.target
      const related = event.relatedTarget
      const button = target.closest<HTMLElement>('.button, .nav-link, .connected-owner-nav button')
      const card = target.closest<HTMLElement>('.stat-card, .panel, .room-card, .listing-card')
      if (button && !(related instanceof Node && button.contains(related))) button.style.removeProperty('translate')
      if (card && !(related instanceof Node && card.contains(related))) card.style.removeProperty('rotate')
    }

    document.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.addEventListener('pointerout', handlePointerOut, { passive: true })
    return () => {
      contentObserver.disconnect()
      revealObserver?.disconnect()
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerout', handlePointerOut)
    }
  }, [activeNav, authenticatedSession, dashboardVisible])

  useEffect(() => {
    if (!roomPhotoDraft) {
      setRoomPhotoDraftUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(roomPhotoDraft)
    setRoomPhotoDraftUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [roomPhotoDraft])
  const saveAppearance = () => {
    try {
      window.localStorage.setItem('boardly-owner-theme', appearance.theme)
      window.localStorage.setItem('boardly-owner-accent', appearance.accentColor)
      window.localStorage.setItem('boardly-owner-background', appearance.backgroundColor)
      setSavedAppearance(appearance)
      setAppearanceSaveMessage('Appearance saved.')
    } catch {
      setAppearanceSaveMessage('Could not save this color combination in this browser.')
    }
  }
  const changeAppearance = (next: AppearancePreference) => {
    setAppearance(next)
    setAppearanceSaveMessage('')
  }

  const refreshPublicListings = useCallback(async () => {
    if (frontendMode.kind !== 'connected') {
      setPublicListings([])
      setPublicListingsError('')
      return
    }

    setPublicListingsLoading(true)
    setPublicListingsError('')

    try {
      const items = await fetchPublicListings()
      const normalized = items.map((item) => {
        const cityKey = item.city.trim().toLowerCase()
        const fallbackLocation = {
          'cebu city': [10.3157, 123.8854],
          'makati city': [14.5547, 121.0244],
          'davao city': [7.0731, 125.6110],
          'surigao city': [9.7832, 125.4845],
          'butuan city': [8.9475, 125.5405],
        } as Record<string, [number, number]>
        const [latitude, longitude] = fallbackLocation[cityKey] ?? [12.8797, 121.7740]
        return {
          id: item.id,
          name: item.name,
          owner: 'Boardly property owner',
          address: item.address_line1,
          barangay: item.barangay,
          city: item.city,
          province: item.province,
          postalCode: item.postal_code,
          latitude,
          longitude,
          description: item.description || 'Available boarding house listing.',
          imageUrl: item.image_url ?? undefined,
          amenities: item.amenities,
          curfew: 'No curfew',
          genderPolicy: 'All genders' as GenderPolicy,
          rooms: item.rooms.map((room) => ({
            name: room.name,
            roomNumber: room.room_number,
            bedCount: room.bed_count,
            roomType: room.room_type,
            roomStyle: room.room_style,
            bathroomAccess: room.bathroom_access,
            rent: Number(room.monthly_rent || 0),
            amenities: room.amenities,
            imageUrl: room.image_url ?? undefined,
          })),
          isOwnerProperty: true,
        } satisfies MarketListing
      })
      setPublicListings(normalized)
    } catch (error) {
      setPublicListings([])
      setPublicListingsError(formatUserError(error, 'Unable to load listings. Please try again.'))
    } finally {
      setPublicListingsLoading(false)
    }
  }, [frontendMode.kind])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshPublicListings() }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshPublicListings])

  const acceptOwnerSession = useCallback((session: AuthResponse) => {
    if (frontendMode.kind !== 'connected') return
    setAuthenticatedSession(session)
    setDashboardVisible(false)
  }, [frontendMode.kind])

  const finishClosureConfirmation = useCallback((requestId: string) => {
    setAuthenticatedSession(null)
    setClosureReceipt(requestId)
  }, [])

  const selectedPreviewProperty = previewProperties.find((property) => property.id === selectedPreviewPropertyId) ?? previewProperties[0]
  const isPrimaryPreviewProperty = selectedPreviewProperty?.id === 'maple-house'
  const allPreviewRooms = isPrimaryPreviewProperty ? dashboardData.rooms : (selectedPreviewProperty?.rooms ?? [])
  const rooms = appMode === 'owner' && previewPlan === 'free' ? allPreviewRooms.slice(0, 5) : allPreviewRooms
  const tenants = isPrimaryPreviewProperty
    ? dashboardData.tenants.filter((tenant) => appMode !== 'owner' || previewPlan !== 'free' || rooms.some((room) => room.name === tenant.room))
    : []
  const expenses = !isPrimaryPreviewProperty ? [] : previewPlan === 'free' && appMode === 'owner' ? [] : dashboardData.expenses
  const scopedPayments = isPrimaryPreviewProperty ? dashboardData.payments : []
  const visibleNavItems = appMode === 'owner'
    ? ownerNavItems.filter((item) => !previewNavFeatures[item.label] || canUseOwnerPlanFeature(previewPlan, previewNavFeatures[item.label]!))
    : renterNavItems
  const restrictedPreviewFeature = appMode === 'owner' ? previewNavFeatures[activeNav] : undefined
  const showPreviewPlanGate = Boolean(restrictedPreviewFeature && !canUseOwnerPlanFeature(previewPlan, restrictedPreviewFeature))
  const pendingRequests = dashboardData.requests.filter((request) => request.status === 'Pending')
  const renterRequests = dashboardData.requests.filter((request) => request.renterName.toLowerCase() === renterName.trim().toLowerCase())
  const acceptedRenterRequests = renterRequests.filter((request) => request.status === 'Accepted')
  const renterPayments = scopedPayments.filter((payment) => payment.renterName.toLowerCase() === renterName.trim().toLowerCase())
  const renterDemoReceipts = dashboardData.demoReceipts.filter((receipt) => receipt.renterName.toLowerCase() === renterName.trim().toLowerCase())
  const currentPeriod = currentPaymentPeriod()
  const demoListings: MarketListing[] = [
    {
      id: 'maple-house',
      imageUrl: '/demo-properties/property-1.jpg',
      isExample: true,
      name: 'Boardly Residence',
      owner: 'Jamie Dela Cruz',
      address: dashboardData.location.address,
      barangay: dashboardData.location.barangay,
      city: dashboardData.location.city,
      province: dashboardData.location.province,
      postalCode: dashboardData.location.postalCode,
      latitude: dashboardData.location.latitude,
      longitude: dashboardData.location.longitude,
      description: 'A welcoming, well-kept boarding house with convenient access to the neighborhood.',
      amenities: dashboardData.propertyAmenities,
      curfew: dashboardData.curfew,
      genderPolicy: dashboardData.genderPolicy,
      rooms: rooms.filter((room) => room.status === 'Vacant').map((room) => ({ name: room.name, roomNumber: room.room_number, bedCount: room.bed_count, roomType: room.bed_count === 1 ? 'single' : 'shared', roomStyle: 'standard', bathroomAccess: room.type.includes('Private bath') ? 'private' : 'shared', rent: room.rent, amenities: room.amenities, imageUrl: room.imageUrl })),
      isOwnerProperty: true,
    },
    ...otherListings.map((listing) => ({
      ...listing,
      city: listing.city,
      isExample: true,
      isOwnerProperty: false,
      rooms: listing.rooms.map((room) => ({ ...room, name: `${listing.name} · ${room.name}` })),
    })),
    ...syntheticListings,
  ].map((listing) => ({
    ...listing,
    rooms: listing.rooms.filter((room) => !dashboardData.requests.some((request) =>
      request.propertyId === listing.id
      && request.roomName === room.name
      && (request.status === 'Pending' || request.status === 'Accepted'))),
  }))
  const mapListings: MarketListing[] = frontendMode.kind === 'connected' && publicListings.length > 0
    ? publicListings
    : demoListings
  const listingMatches = (listing: MarketListing, query: string) => {
    const haystack = `${listing.name} ${listing.address} ${listing.barangay} ${listing.city} ${listing.province} ${listing.postalCode}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  }
  const curfewMinutes = (value: string) => {
    if (value === 'No curfew') return Number.POSITIVE_INFINITY
    const match = value.match(/^(\d{1,2}):(\d{2}) (AM|PM)$/)
    if (!match) return -1
    const hour = Number(match[1]) % 12 + (match[3] === 'PM' ? 12 : 0)
    return hour * 60 + Number(match[2])
  }
  const matchesGenderPreference = (policy: GenderPolicy) => {
    if (preferredGenderPolicy === 'Any policy') return true
    if (preferredGenderPolicy === 'Men only') return policy === 'All genders' || policy === 'Men only' || policy === 'Separate rooms for men and women'
    if (preferredGenderPolicy === 'Women only') return policy === 'All genders' || policy === 'Women only' || policy === 'Separate rooms for men and women'
    return policy === 'All genders' || policy === 'Separate rooms for men and women'
  }
  const roomMatchesRequirements = (listing: MarketListing, room: MarketListing['rooms'][number]) => {
    const roomType = room.bedCount ? (room.bedCount === 1 ? 'Single' : 'Shared') : room.roomType === 'shared' || room.name.includes('Shared') ? 'Shared' : 'Single'
    return (!maxBudget || room.rent <= Number(maxBudget))
      && (desiredRoomType === 'Any type' || roomType === desiredRoomType)
      && requiredAmenities.every((amenity) => listing.amenities.includes(amenity) || room.amenities.includes(amenity))
  }
  const filteredListings = mapListings.filter((listing) => {
    const matchesCurfew = latestCurfew === 'Any curfew'
      || (latestCurfew === 'No curfew'
        ? listing.curfew === 'No curfew'
        : listing.curfew === 'No curfew'
          || curfewMinutes(listing.curfew) >= 0 && curfewMinutes(listing.curfew) <= curfewMinutes(latestCurfew))
    return listingMatches(listing, listingSearch)
      && matchesGenderPreference(listing.genderPolicy)
      && matchesCurfew
      && listing.rooms.some((room) => roomMatchesRequirements(listing, room))
  })
  const normalizeCitySearch = (value: string) => value.trim().toLocaleLowerCase().replace(/\bcity\b/g, '').replace(/\s+/g, ' ').trim()
  const normalizedCitySearch = normalizeCitySearch(listingSearch)
  const matchingCityListings = normalizedCitySearch
    ? mapListings.filter((listing) => normalizeCitySearch(listing.city) === normalizedCitySearch)
    : []
  const cityFallbackCenters: Record<string, [number, number]> = {
    tandag: [9.0789, 126.1986],
  }
  const searchedCityCenter: [number, number] | undefined = matchingCityListings.length
    ? [
        matchingCityListings.reduce((total, listing) => total + listing.latitude, 0) / matchingCityListings.length,
        matchingCityListings.reduce((total, listing) => total + listing.longitude, 0) / matchingCityListings.length,
      ]
    : cityFallbackCenters[normalizedCitySearch]
  const selectedListing = filteredListings.find((listing) => listing.id === selectedListingId)
  const selectedListingRoom = selectedListing?.rooms.find((room) => room.name === requestRoom)
  const activeConversation = dashboardData.conversations.find((conversation) => conversation.id === activeConversationId)
  const clearRoomRequirements = () => {
    setMaxBudget('')
    setDesiredRoomType('Any type')
    setPreferredGenderPolicy('Any policy')
    setLatestCurfew('Any curfew')
    setRequiredAmenities([])
  }
  const visibleTenants = tenants.filter((tenant) => {
    const search = tenantSearch.trim().toLowerCase()
    const matchesSearch = !search || tenant.name.toLowerCase().includes(search) || tenant.room.toLowerCase().includes(search)
    const selectedPaymentFilter = previewPlan === 'free' && paymentFilter === 'Overdue' ? 'All payments' : paymentFilter
    const matchesFilter = activeNav !== 'Payments'
      || selectedPaymentFilter === 'All payments'
      || (selectedPaymentFilter === 'Paid' && tenant.status === 'Paid')
      || (selectedPaymentFilter === 'Due soon' && tenant.status === 'Due soon')
      || (selectedPaymentFilter === 'Overdue' && tenant.status === 'Overdue')
    return matchesSearch && matchesFilter
  })

  const visibleRooms = rooms.filter((room) => roomFilter === 'All rooms' || room.status === roomFilter)
  const focusedRoom = rooms.find((room) => room.name === expandedRoomName)
  const visibleExpenses = expenses.filter((expense) => expenseFilter === 'All categories' || expense.category === expenseFilter)
  const collectedRent = tenants.filter((tenant) => tenant.status === 'Paid').reduce((sum, tenant) => sum + tenant.amount, 0)
  const expectedRent = tenants.reduce((sum, tenant) => sum + tenant.amount, 0)
  const monthlyExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0)
  const utilityExpenses = expenses.filter((expense) => expense.category === 'Utilities').reduce((sum, expense) => sum + expense.amount, 0)
  const maintenanceExpenses = expenses.filter((expense) => expense.category === 'Maintenance').reduce((sum, expense) => sum + expense.amount, 0)
  const expectedTenantCount = tenants.length
  const paidTenantCount = tenants.filter((tenant) => tenant.status === 'Paid').length
  const occupiedRoomCount = rooms.filter((room) => room.status === 'Occupied').length
  const availableRoomCount = rooms.filter((room) => room.status === 'Vacant').length
  const roomCount = rooms.length
  const outstandingRent = Math.max(0, expectedRent - collectedRent)
  const overdueRent = tenants.filter((tenant) => tenant.status === 'Overdue').reduce((sum, tenant) => sum + tenant.amount, 0)
  const pendingRent = Math.max(0, outstandingRent - overdueRent)
  const financialSnapshot = financialPeriod === 'Last Month'
    ? { income: 63000, received: 51000, expenses: 23200 }
    : financialPeriod === 'Last 3 Months'
      ? { income: 194000, received: 157000, expenses: 72000 }
      : { income: 68000, received: collectedRent, expenses: 25500 }

  const getAssistantReply = (question: string) => {
    const normalized = question.toLowerCase()
    if (normalized.includes('vacan') || normalized.includes('available') || normalized.includes('room')) {
      return `There are ${availableRoomCount} rooms marked available in your overview. ${rooms.filter((room) => room.status === 'Vacant').length} room listings are currently shown in the room list.`
    }
    if (normalized.includes('overdue') || normalized.includes('late') || normalized.includes('payment') || normalized.includes('rent')) {
      const overdueTenants = tenants.filter((tenant) => tenant.status === 'Overdue')
      const dueSoonTenants = tenants.filter((tenant) => tenant.status === 'Due soon')
      return `The dashboard shows ${formatPeso(outstandingRent)} outstanding. ${overdueTenants.length} tenant${overdueTenants.length === 1 ? '' : 's'} ${overdueTenants.length === 1 ? 'is' : 'are'} overdue${overdueTenants.length ? ` (${overdueTenants.map((tenant) => tenant.name).join(', ')})` : ''}, and ${dueSoonTenants.length} ${dueSoonTenants.length === 1 ? 'payment is' : 'payments are'} due soon.`
    }
    if (normalized.includes('expense') || normalized.includes('spend') || normalized.includes('profit') || normalized.includes('cost')) {
      const topExpense = [...expenses].sort((first, second) => second.amount - first.amount)[0]
      return `Recorded expenses total ${formatPeso(monthlyExpenses)} and estimated net profit is ${formatPeso(expectedRent - monthlyExpenses)}. The largest item in the list is ${topExpense ? `${topExpense.item} (${formatPeso(topExpense.amount)})` : 'not available yet'}.`
    }
    if (normalized.includes('tenant') || normalized.includes('occup')) {
      return `There are ${expectedTenantCount} active tenants and ${occupiedRoomCount} occupied rooms. ${tenants.filter((tenant) => tenant.status === 'Paid').length} tenants are marked as paid in the rent list.`
    }
    return 'I can summarize room availability, tenant rent status, or recorded expenses. Try one of the suggestions below. This preview uses the dashboard’s mock data only.'
  }

  const askAssistant = (question: string) => {
    const text = question.trim()
    if (!text) return
    setAssistantMessages((messages) => [
      ...messages,
      { id: crypto.randomUUID(), role: 'owner', text },
      { id: crypto.randomUUID(), role: 'assistant', text: getAssistantReply(text) },
    ])
    setAssistantDraft('')
  }

  const saveDashboardData = (nextData: DashboardData) => {
    setDashboardData(nextData)
    setNotice('')
  }

  const scrollDemoContentToTop = (behavior: ScrollBehavior = 'auto') => {
    document.querySelector('.prototype-page')?.scrollTo({ top: 0, behavior })
  }

  const savePropertyLocation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const { latitude, longitude } = locationDraft
    if (!locationDraft.address.trim() || !locationDraft.barangay.trim() || !locationDraft.city.trim() || !locationDraft.province.trim()
      || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || latitude < 4.5 || latitude > 21.5 || longitude < 116 || longitude > 127) {
      setNotice('Add a complete Philippine address and a map pin inside the Philippines.')
      return
    }
    saveDashboardData({
      ...dashboardData,
      location: { ...locationDraft },
      propertyAmenities: propertyAmenitiesDraft,
      curfew: curfewDraft,
      genderPolicy: genderPolicyDraft,
    })
    setNotice('')
    setLocationSaveCelebration(true)
  }

  useEffect(() => {
    if (!locationSaveCelebration) return undefined
    const timeoutId = window.setTimeout(() => setLocationSaveCelebration(false), 3200)
    return () => window.clearTimeout(timeoutId)
  }, [locationSaveCelebration])

  const startConversation = (listing: MarketListing, name = renterName) => {
    const existing = dashboardData.conversations.find((conversation) =>
      conversation.propertyId === listing.id && conversation.renterName.toLowerCase() === name.trim().toLowerCase())
    if (existing) {
      setActiveConversationId(existing.id)
      setAppMode('renter')
      setActiveNav('Messages')
      return
    }
    const conversation: Conversation = {
      id: crypto.randomUUID(),
      propertyId: listing.id,
      propertyName: listing.name,
      renterName: name.trim() || 'Renter',
      messages: [],
    }
    saveDashboardData({ ...dashboardData, conversations: [...dashboardData.conversations, conversation] })
    setActiveConversationId(conversation.id)
    setAppMode('renter')
    setActiveNav('Messages')
  }

  const sendConversationMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = messageDraft.trim()
    if (!text || !activeConversation) return
    const message: ConversationMessage = {
      id: crypto.randomUUID(),
      sender: appMode === 'renter' ? 'renter' : 'owner',
      text,
      sentAt: currentMessageTime(),
    }
    saveDashboardData({
      ...dashboardData,
      conversations: dashboardData.conversations.map((conversation) =>
        conversation.id === activeConversation.id
          ? { ...conversation, messages: [...conversation.messages, message] }
          : conversation),
    })
    setMessageDraft('')
  }

  const submitStayRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const roomToRequest = selectedListing?.rooms.find((room) => room.name === requestRoom) ?? selectedListing?.rooms[0]
    if (!selectedListing || !roomToRequest) {
      setNotice('Choose an available room before sending a stay request.')
      return
    }
    const name = renterName.trim()
    if (!name) {
      setNotice('Enter your name before sending a stay request.')
      return
    }
    const request: StayRequest = {
      id: crypto.randomUUID(),
      propertyId: selectedListing.id,
      propertyName: selectedListing.name,
      roomName: roomToRequest.name,
      renterName: name,
      renterPhone: '',
      monthlyRent: roomToRequest.rent,
      message: requestMessage.trim(),
      createdAt: currentRequestDate(),
      status: 'Pending',
      movedIn: false,
    }
    const conversation: Conversation = {
      id: crypto.randomUUID(),
      propertyId: selectedListing.id,
      propertyName: selectedListing.name,
      renterName: name,
      messages: [{
        id: crypto.randomUUID(),
        sender: 'renter',
        text: `Hi, I sent a stay request for ${request.roomName}.${request.message ? ` ${request.message}` : ''}`,
        sentAt: currentMessageTime(),
      }],
    }
    const existingConversation = dashboardData.conversations.find((item) =>
      item.propertyId === selectedListing.id && item.renterName.toLowerCase() === name.toLowerCase())
    const conversations = existingConversation
      ? dashboardData.conversations.map((item) => item.id === existingConversation.id
        ? { ...item, messages: [...item.messages, conversation.messages[0]] }
        : item)
      : [...dashboardData.conversations, conversation]
    saveDashboardData({ ...dashboardData, requests: [...dashboardData.requests, request], conversations })
    setRequestMessage('')
    setNotice('Request added.')
    setActiveNav('My requests')
  }

  const updateStayRequest = (request: StayRequest, status: 'Accepted' | 'Declined') => {
    if (request.status !== 'Pending') return
    const nextRequests = dashboardData.requests.map((item) => item.id === request.id ? { ...item, status } : item)
    if (status === 'Declined') {
      saveDashboardData({ ...dashboardData, requests: nextRequests })
      return
    }
    if (dashboardData.tenants.some((tenant) => tenant.name.toLowerCase() === request.renterName.toLowerCase())) {
      setNotice(`Cannot approve this request: ${request.renterName} already has an active tenant record in this preview.`)
      return
    }
    const existingRoom = rooms.find((room) => room.name === request.roomName)
    const roomAlreadyBooked = dashboardData.requests.some((item) =>
      item.id !== request.id
      && item.propertyId === request.propertyId
      && item.roomName === request.roomName
      && item.status === 'Accepted')
    if (roomAlreadyBooked || (existingRoom && existingRoom.status !== 'Vacant')) {
      setNotice(`Cannot accept this request: ${request.roomName} is no longer available.`)
      return
    }
    const nextRooms = existingRoom
      ? rooms.map((room) => room.name === request.roomName ? { ...room, status: 'Reserved' as const, tenant: undefined } : room)
      : [...rooms, {
        name: request.roomName,
        room_number: request.roomName.match(/\bRoom\s+([A-Za-z0-9-]+)/i)?.[1] ?? 'NEW',
        bed_count: 1,
        type: 'Boarding room',
        rent: request.monthlyRent,
        status: 'Reserved' as const,
        amenities: [],
      }]
    saveDashboardData({
      ...dashboardData,
      rooms: nextRooms,
      requests: nextRequests,
    })
    setNotice('Request approved. The room is reserved until move-in is confirmed.')
  }

  const openModal = (nextModal: Exclude<ModalState, null>) => {
    setModalError('')
    setRoomPhotoDraft(null)
    setModal(nextModal)
  }

  const closeModal = () => {
    setModalError('')
    setRoomPhotoDraft(null)
    setModal(null)
    setFocusedRoomEditing(false)
  }

  const closeRoomFocus = () => {
    if (!expandedRoomName || roomViewClosing) return
    setRoomViewClosing(true)
    window.setTimeout(() => {
      setExpandedRoomName(null)
      setRoomViewClosing(false)
    }, 260)
  }

  const updateTenant = (updatedTenant: Tenant) => {
    saveDashboardData({
      ...dashboardData,
      tenants: dashboardData.tenants.map((tenant) => tenant.name === updatedTenant.name ? updatedTenant : tenant),
    })
  }

  const payRent = (request: StayRequest) => {
    setDemoPaymentMethod('Cash')
    setDemoPaymentDialog({ request })
  }

  const confirmDemoPayment = () => {
    const dialog = demoPaymentDialog
    if (!dialog || dialog.receipt) return
    const request = dialog.request
    const id = crypto.randomUUID()
    const receipt: DemoPaymentReceipt = {
      id,
      receiptNumber: `DEMO-${id.slice(0, 8).toUpperCase()}`,
      requestId: request.id,
      renterName: request.renterName,
      propertyName: request.propertyName,
      roomName: request.roomName,
      amount: request.monthlyRent,
      period: currentPaymentPeriod(),
      paidAt: currentRequestDate(),
      method: demoPaymentMethod,
    }
    saveDashboardData({
      ...dashboardData,
      demoReceipts: [
        ...dashboardData.demoReceipts.filter((item) => item.requestId !== request.id || item.period !== receipt.period),
        receipt,
      ],
    })
    setDemoPaymentDialog({ request, receipt })
  }

  const confirmMoveIn = (request: StayRequest) => {
    if (request.status !== 'Accepted' || request.movedIn) return
    const initials = request.renterName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
    const existingTenant = dashboardData.tenants.some((tenant) => tenant.name.toLowerCase() === request.renterName.toLowerCase() && tenant.room === request.roomName)
    const existingRoom = dashboardData.rooms.find((room) => room.name === request.roomName)
    const tenant: Tenant = {
      name: request.renterName,
      initials,
      room: request.roomName,
      amount: request.monthlyRent,
      dueDate: nextRentDueDate(),
      status: 'Due soon',
      presence_status: 'unknown',
      color: 'blue',
    }
    saveDashboardData({
      ...dashboardData,
      tenants: existingTenant ? dashboardData.tenants : [...dashboardData.tenants, tenant],
      rooms: existingRoom
        ? dashboardData.rooms.map((room) => room.name === request.roomName ? { ...room, status: 'Occupied', tenant: request.renterName } : room)
        : [...dashboardData.rooms, { name: request.roomName, room_number: 'NEW', bed_count: 1, type: 'Boarding room', rent: request.monthlyRent, status: 'Occupied', amenities: [], tenant: request.renterName }],
      requests: dashboardData.requests.map((item) => item.id === request.id ? { ...item, movedIn: true } : item),
    })
    setNotice('Move-in confirmed. The renter is now linked to the owner’s tenant and rent records.')
  }

  const deleteExpense = (expense: Expense) => {
    if (!window.confirm(`Delete ${expense.item}? This removes the expense from this preview.`)) return
    saveDashboardData({
      ...dashboardData,
      expenses: dashboardData.expenses.filter((item) => item.id !== expense.id),
    })
    closeModal()
    setNotice(`Expense deleted: ${expense.item}`)
  }

  const submitModal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setModalError('')
    const values = new FormData(event.currentTarget)
    const value = (name: string) => String(values.get(name) ?? '').trim()
    const checkedValues = (name: string) => values.getAll(name).map(String)
    const amount = Number(value('amount'))

    if (modal?.type === 'property') {
      const name = value('propertyName')
      const address = value('propertyAddress')
      const barangay = value('propertyBarangay')
      const city = value('propertyCity')
      const province = value('propertyProvince')
      const postalCode = value('propertyPostalCode')
      const curfew = value('propertyCurfew')
      const genderPolicy = value('propertyGenderPolicy') as GenderPolicy
      if (!name || !address || !barangay || !city || !province || !postalCode) {
        setModalError('Complete the property name and address details.')
        return
      }
      if (previewProperties.some((property) => property.name.toLowerCase() === name.toLowerCase())) {
        setModalError('A property with this name already exists.')
        return
      }
      const propertyId = crypto.randomUUID()
      setPreviewProperties((current) => [...current, {
        id: propertyId,
        name,
        address,
        barangay,
        city,
        province,
        postalCode,
        amenities: checkedValues('propertyAmenities'),
        curfew,
        genderPolicy,
        rooms: [],
      }])
      setSelectedPreviewPropertyId(propertyId)
      setNotice(`Property added: ${name}`)
    } else if (modal?.type === 'tenant') {
      const name = value('name')
      const roomName = value('room')
      const room = rooms.find((item) => item.name === roomName)
      if (tenants.some((tenant) => tenant.name.toLowerCase() === name.toLowerCase())) {
        setModalError('A tenant with this name is already on the list.')
        return
      }
      if (!name || !room) {
        setModalError('Enter a tenant name and choose a vacant room.')
        return
      }
      const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
      const presenceStatus = value('presenceStatus') as Exclude<Tenant['presence_status'], 'unknown'>
      if (!presenceStatus) {
        setModalError('Choose the tenant presence status.')
        return
      }
      const tenant: Tenant = { name, initials, room: room.name, amount: room.rent, dueDate: nextRentDueDate(), status: 'Due soon', presence_status: presenceStatus, color: 'blue' }
      saveDashboardData({
        ...dashboardData,
        tenants: [...dashboardData.tenants, tenant],
        rooms: dashboardData.rooms.map((item) => item.name === room.name ? { ...item, status: 'Occupied', tenant: name } : item),
      })
    } else if (modal?.type === 'room') {
      if (appMode === 'owner' && previewPlan === 'free' && dashboardData.rooms.length >= 5) {
        setModalError('The Free plan includes up to five rooms. Compare plans to preview a higher room limit.')
        return
      }
      const name = value('name')
      const roomNumber = value('roomNumber')
      const bedCount = Number(value('bedCount'))
      const roomStyle = value('roomStyle') === 'studio' ? 'Studio' : 'Standard'
      const bathroomAccess = value('bathroomAccess') === 'private' ? 'Private bathroom' : 'Shared bathroom'
      if (rooms.some((room) => room.name.toLowerCase() === name.toLowerCase() || room.room_number.toLowerCase() === roomNumber.toLowerCase())) {
        setModalError('That room name or number is already in use.')
        return
      }
      if (!name || !roomNumber || !Number.isInteger(bedCount) || bedCount < 1 || bedCount > 100 || !Number.isFinite(amount) || amount <= 0) {
        setModalError('Enter the room number, bed count, and a valid monthly rent.')
        return
      }
      const selectedPhoto = values.get('roomPhoto')
      if (selectedPhoto instanceof File && selectedPhoto.size > 5 * 1024 * 1024) {
        setModalError('Choose a room photo smaller than 5 MB.')
        return
      }
      const imageUrl = selectedPhoto instanceof File && selectedPhoto.size > 0
        ? URL.createObjectURL(selectedPhoto)
        : undefined
      saveDashboardData({
        ...dashboardData,
        rooms: [...dashboardData.rooms, { name, room_number: roomNumber, bed_count: bedCount, type: `${bedCount === 1 ? 'Single occupancy' : `${bedCount}-bed shared room`} · ${roomStyle} · ${bathroomAccess}`, rent: amount, status: 'Vacant', amenities: checkedValues('roomAmenities'), imageUrl }],
      })
      setRoomPhotoDraft(null)
    } else if (modal?.type === 'expense') {
      const item = value('item')
      if (!item || !Number.isFinite(amount) || amount <= 0) {
        setModalError('Enter an expense name and a valid amount.')
        return
      }
      const expense: Expense = {
        id: modal.expense?.id ?? crypto.randomUUID(),
        item,
        category: value('category'),
        date: value('date'),
        amount,
      }
      saveDashboardData({
        ...dashboardData,
        expenses: modal.expense
          ? dashboardData.expenses.map((item) => item.id === expense.id ? expense : item)
          : [expense, ...dashboardData.expenses],
      })
      setNotice(modal.expense ? `Expense updated: ${expense.item}` : `Expense added: ${expense.item}`)
    } else if (modal?.type === 'payment') {
      const paidTenant = modal.tenant
      const linkedRequest = dashboardData.requests.find((request) => request.status === 'Accepted'
        && request.movedIn
        && request.renterName.toLowerCase() === paidTenant.name.toLowerCase()
        && request.roomName === paidTenant.room)
      const nextPayment: RentPayment | null = linkedRequest ? {
        id: crypto.randomUUID(),
        requestId: linkedRequest.id,
        renterName: linkedRequest.renterName,
        propertyName: linkedRequest.propertyName,
        roomName: linkedRequest.roomName,
        amount: paidTenant.amount,
        period: currentPeriod,
        paidAt: currentRequestDate(),
        method: 'Owner-recorded sample',
      } : null
      const payments = nextPayment
        ? [...scopedPayments.filter((payment) => payment.requestId !== nextPayment.requestId || payment.period !== nextPayment.period), nextPayment]
        : scopedPayments
      saveDashboardData({
        ...dashboardData,
        tenants: dashboardData.tenants.map((tenant) => tenant.name === paidTenant.name && tenant.room === paidTenant.room ? { ...tenant, status: 'Paid' } : tenant),
        payments,
      })
    } else if (modal?.type === 'room-status') {
      const room = modal.room
      const status = value('status') as Room['status']
      const assignedTenant = value('tenant')
      if (status === 'Occupied' && !assignedTenant && !room.tenant) {
        setModalError('Choose a tenant before marking this room occupied.')
        return
      }
      saveDashboardData({
        ...dashboardData,
        rooms: dashboardData.rooms.map((item) => item.name === room.name ? {
          ...item,
          status,
          tenant: status === 'Occupied' ? (assignedTenant || item.tenant) : undefined,
          amenities: checkedValues('roomAmenities'),
        } : item),
      })
    }

    closeModal()
    setNotice('')
  }

  const downloadReport = () => {
    const rows = [
      ['Boardly property report', currentMonthLabel()],
      ['Rooms', String(roomCount)],
      ['Occupied', String(occupiedRoomCount)],
      ['Vacant', String(availableRoomCount)],
      ['Monthly income', formatPeso(expectedRent)],
      ['Rent received', formatPeso(collectedRent)],
      ['Outstanding rent', formatPeso(outstandingRent)],
      ['Expenses', formatPeso(monthlyExpenses)],
      ['Estimated profit', formatPeso(expectedRent - monthlyExpenses)],
    ]
    const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'boardly-property-report.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const enterRenterPreview = (nickname: string) => {
    scrollDemoContentToTop()
    setRenterName(nickname.trim() || 'Taylor Sample')
    setAppMode('renter')
    setActiveNav('Find a room')
    setSelectedListingId('')
    setRequestRoom('')
    setNotice('')
    setDashboardVisible(true)
  }

  const previewOwnerDashboard = (plan: OwnerPlanCode = 'free') => {
    scrollDemoContentToTop()
    setPreviewPlan(normalizeOwnerPlan(plan))
    setAppMode('owner')
    setActiveNav('Dashboard')
    setNotice('')
    setDashboardVisible(true)
  }

  const exitOwnerPreview = () => {
    scrollDemoContentToTop()
    setDashboardVisible(false)
    setActiveNav('Dashboard')
    setPreviewPlan('free')
    const freshData = loadDashboardData()
    setDashboardData(freshData)
    setLocationDraft(freshData.location)
    setPropertyAmenitiesDraft(freshData.propertyAmenities)
    setCurfewDraft(freshData.curfew)
    setGenderPolicyDraft(freshData.genderPolicy)
    setNotificationRead(false)
    setNotice('')
  }

  if (closureReceipt) {
    return <main className="auth-shell"><section className="auth-card" role="status"><span className="auth-kicker">CLOSURE REQUEST CONFIRMED</span><h1>You are signed out</h1><p>Your sign-in has been disabled and your request is queued for privacy review. Your linked records were not deleted or changed.</p><p>Save this request reference for follow-up:</p><code>{closureReceipt}</code></section></main>
  }

  if (frontendMode.kind === 'unavailable') {
    return <main className="auth-shell"><section className="auth-card" role="alert"><span className="auth-kicker">CONNECTED MODE</span><h1>Owner sign-in is unavailable.</h1><p>{frontendMode.message}</p><p>Demo mode was not opened because connected mode was explicitly requested.</p></section></main>
  }

  if (authenticatedSession && frontendMode.kind === 'connected') {
    if (authenticatedSession.platform_role === 'privacy_reviewer') {
      return <PrivacyClosureDashboard onLogout={() => setAuthenticatedSession(null)} />
    }
    if (authenticatedSession.platform_role === 'verification_reviewer' || authenticatedSession.platform_role === 'verification_admin') {
      return <ReviewerDashboard onLogout={() => setAuthenticatedSession(null)} />
    }
    if (authenticatedSession.platform_role === 'renter') {
      return <AuthenticatedRenterWorkspace session={authenticatedSession} onLogout={() => setAuthenticatedSession(null)} onClosureConfirmed={finishClosureConfirmation} />
    }
    return <AuthenticatedOwnerWorkspace
      session={authenticatedSession}
      onLogout={() => setAuthenticatedSession(null)}
      onClosureConfirmed={finishClosureConfirmation}
      appearance={appearance}
      savedAppearance={savedAppearance}
      onAppearanceChange={changeAppearance}
      onAppearanceSave={saveAppearance}
      appearanceSaveMessage={appearanceSaveMessage}
    />
  }

  if (!dashboardVisible) {
    return <div className="prototype-page"><Suspense fallback={<div className="auth-loading">Loading Boardly…</div>}><AuthExperience onEnterRenter={enterRenterPreview} onPreviewOwner={previewOwnerDashboard} onOwnerAuthenticated={acceptOwnerSession} onRenterAuthenticated={setAuthenticatedSession} /></Suspense></div>
  }

  return (
    <>
    <div className="prototype-page">
    <div
      className={`app-shell theme-${appearance.theme}${appMode === 'owner' ? ' owner-mode' : ''}`}
      style={{
        '--boardly-accent': appearance.accentColor,
        '--boardly-accent-foreground': accentTextColor,
        '--boardly-page-background': appearance.backgroundColor,
      } as CSSProperties}
    >
      <aside className="sidebar">
        <a className="brand" href="#overview" onClick={() => setActiveNav(appMode === 'owner' ? 'Dashboard' : 'Find a room')}>
          <img src={boardlyLogo} alt="Boardly" />
        </a>

        {appMode === 'owner' && <div className="side-label">OWNER WORKSPACE</div>}
        <nav className="side-nav" aria-label="Main navigation">
          {visibleNavItems.map((item) => (
            <button
              type="button"
              className={`nav-link${activeNav === item.label ? ' active' : ''}`}
              key={item.label}
              aria-label={item.label}
              title={item.label}
              aria-current={activeNav === item.label ? 'page' : undefined}
              onClick={() => {
                if (appMode === 'renter') setNotice('')
                setActiveNav(item.label)
                scrollDemoContentToTop('smooth')
              }}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.label === 'Rooms' && <span className="nav-count">{roomCount}</span>}
              {item.label === 'Stay requests' && pendingRequests.length > 0 && <span className="nav-count">{pendingRequests.length}</span>}
              {item.label === 'My requests' && renterRequests.filter((request) => request.status === 'Pending').length > 0 && <span className="nav-count">{renterRequests.filter((request) => request.status === 'Pending').length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <div className="help-card">
          <span className="help-icon">?</span>
          <strong>Need a hand?</strong>
          <p>{appMode === 'owner' ? 'Manage your rooms and residents.' : 'Find a place that feels like home.'}</p>
          <a href="mailto:hello@boardly.app">Visit help center <span>↗</span></a>
        </div>
      </aside>

      <main className="main-area" id="overview">
        <header className="topbar">
          <div className="topbar-actions">
            {appMode === 'owner' && <label className="property-select">
              <span className="property-dot" />
              <select aria-label="Select property" value={selectedPreviewPropertyId} onChange={(event) => setSelectedPreviewPropertyId(event.target.value)}>
                {previewProperties.map((property) => <option value={property.id} key={property.id}>{property.name}</option>)}
              </select>
              <Icon name="chevron" size={15} />
            </label>}
            {appMode === 'owner' && <>
              <button className="icon-button search-button" aria-label="Search" type="button" onClick={() => setActiveNav(appMode === 'owner' ? 'Tenants' : 'Find a room')}><Icon name="search" /></button>
              <button className="notification-button" aria-label={`Notifications${notificationRead ? '' : ', unread'}`} type="button" onClick={() => { setActiveNav('Notifications'); setNotificationRead(true) }}>
                <Icon name="bell" />{!notificationRead && <span className="notification-dot" />}
              </button>
              <details className="preview-account-menu"><summary aria-label="My profile menu"><span className="preview-account-label">My profile</span></summary><div className="preview-account-dropdown"><strong>Jamie Dela Cruz</strong><small>Property owner</small><button type="button" onClick={(event) => { setActiveNav('Owner profile'); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="users" size={16} />Profile</button><button type="button" onClick={(event) => { setActiveNav('Settings'); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="settings" size={16} />Settings</button><div className="preview-account-divider" /><button className="is-logout" type="button" onClick={exitOwnerPreview}>Log out</button></div></details>
            </>}
            {appMode === 'renter' && <details className="preview-account-menu renter-preview-account-menu"><summary aria-label="Renter profile menu"><span className="preview-account-label">Profile</span><Icon name="chevron" size={15} /></summary><div className="preview-account-dropdown"><strong>{renterName}</strong><small>Renter</small><button type="button" onClick={(event) => { setActiveNav('Renter profile'); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="users" size={16} />Profile</button><button type="button" onClick={(event) => { setActiveNav('Renter settings'); event.currentTarget.closest('details')?.removeAttribute('open') }}><Icon name="settings" size={16} />Settings</button><div className="preview-account-divider" /><button className="is-logout" type="button" onClick={exitOwnerPreview}>Log out</button></div></details>}
          </div>
        </header>

        <div className="dashboard-content">
          {showNotice && <div className="storage-notice" role="status">{notice}</div>}
          {locationSaveCelebration && activeNav === 'Property location' && <div className="location-save-celebration" role="status" aria-live="polite">
            <div className="location-save-celebration-card">
              <span className="location-save-check" aria-hidden="true"><Icon name="check" size={24} /></span>
              <strong>Saved successfully</strong>
              <small>Your property location details are updated.</small>
              <span className="location-save-decor location-save-decor-left" aria-hidden="true" />
              <span className="location-save-decor location-save-decor-right" aria-hidden="true" />
            </div>
          </div>}
          <div key={activeNav} className="page-motion">
          {showPreviewPlanGate ? <PreviewPlanGate feature={restrictedPreviewFeature!} plan={previewPlan} onViewPlans={exitOwnerPreview} /> : activeNav === 'Dashboard' && appMode === 'owner' && previewPlan === 'free' ? <BasicOwnerDashboard rooms={rooms} tenants={tenants} onNavigate={setActiveNav} /> : activeNav === 'Dashboard' ? <>
          <section className="welcome-row">
            <div>
              <div className="eyebrow">{currentDayLabel()}</div>
              <h1>{currentGreeting()}, Jamie</h1>
              <p className="welcome-copy">Here’s what’s happening at your property today.</p>
            </div>
            <div className="header-buttons">
              <button className="button button-secondary" type="button" onClick={downloadReport}><Icon name="download" size={16} /> Export report</button>
              <button className="button button-primary" type="button" onClick={() => setActiveNav('Tenants')}><Icon name="users" size={16} /> View tenants</button>
            </div>
          </section>

          <section className="stats-grid" aria-label="Property summary">
            <article className="stat-card occupancy-card" id="rooms">
              <div className="stat-heading"><span>Occupancy</span><span className="stat-icon icon-lilac"><Icon name="door" size={17} /></span></div>
              <div className="stat-value">{Math.round(occupiedRoomCount / roomCount * 100)}<span className="stat-unit">%</span></div>
              <div className="stat-foot"><span>Current occupancy</span></div>
              <div className="occupancy-progress"><span style={{ width: `${occupiedRoomCount / roomCount * 100}%` }} /></div>
            </article>
            <article className="stat-card">
            <div className="stat-heading"><span>Monthly income</span><span className="stat-icon icon-green"><Icon name="receipt" size={17} /></span></div>
            <div className="stat-value money">{formatPeso(expectedRent)}</div>
            <div className="stat-foot"><span>Expected this month</span></div>
              <div className="mini-bars" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i className="bar-highlight" /><i /></div>
            </article>
            <article className="stat-card" id="payments">
              <div className="stat-heading"><span>Outstanding</span><span className="stat-icon icon-amber"><Icon name="clock" size={17} /></span></div>
              <div className="stat-value money">{formatPeso(outstandingRent)}</div>
              <div className="stat-foot"><span>{tenants.filter((tenant) => tenant.status !== 'Paid').length} payments</span></div>
              <div className="outstanding-line"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div>
            </article>
            <article className="stat-card profit-card" id="expenses">
              <div className="stat-heading"><span>Est. net profit</span><span className="stat-icon icon-blue"><Icon name="chart" size={17} /></span></div>
              <div className="stat-value money">{formatPeso(expectedRent - monthlyExpenses)}</div>
              <div className="stat-foot"><span>{formatPeso(monthlyExpenses)} in expenses</span></div>
              <div className="profit-sparkline" aria-hidden="true"><svg viewBox="0 0 240 30" preserveAspectRatio="none"><path d="M0 24 C20 20 22 22 38 16 S60 18 77 13 100 19 117 11 138 16 154 8 180 13 198 6 219 11 240 2" /></svg></div>
            </article>
          </section>

          <section className="middle-grid">
            <article className="panel revenue-panel">
              <div className="panel-header">
                <div><h2>Income &amp; expenses</h2><p>A look at your property’s finances</p></div>
                <button className="select-button" type="button" aria-label={`Reporting period: ${financialPeriod}. Change period`} onClick={() => setFinancialPeriod((period) => period === 'This Month' ? 'Last Month' : period === 'Last Month' ? 'Last 3 Months' : 'This Month')}>
                  {financialPeriod === 'This Month' ? currentMonthLabel() : financialPeriod}<Icon name="chevron" size={15} />
                </button>
              </div>
              <div className="chart-summary">
                <div><span className="chart-summary-label">TOTAL INCOME</span><strong>{formatPeso(collectedRent)}</strong><span className="trend positive"><Icon name="arrow-up" size={13} /> 10.4%</span></div>
                <div className="chart-summary-divider" />
                <div><span className="chart-summary-label">TOTAL EXPENSES</span><strong>{formatPeso(monthlyExpenses)}</strong><span className="trend neutral">This period</span></div>
                <div className="chart-legend"><span><i className="legend-income" />Income</span><span><i className="legend-expenses" />Expenses</span></div>
              </div>
              <div className="chart-wrap">
                <div className="chart-y-labels"><span>₱60k</span><span>₱45k</span><span>₱30k</span><span>₱15k</span><span>₱0</span></div>
                <div className="chart-plot">
                  <div className="chart-grid-lines"><i /><i /><i /><i /><i /></div>
                  <svg viewBox="0 0 650 175" preserveAspectRatio="none" role="img" aria-label="Income and expenses trend from May to October">
                    <defs><linearGradient id="income-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#1688e8" stopOpacity=".18" /><stop offset="100%" stopColor="#1688e8" stopOpacity="0" /></linearGradient></defs>
                    <path className="income-area" d="M0 78 C38 75 53 52 91 57 S145 82 182 64 228 38 273 48 319 60 364 36 412 43 455 28 503 52 545 32 608 17 650 8 V175 H0 Z" />
                    <path className="income-line" d="M0 78 C38 75 53 52 91 57 S145 82 182 64 228 38 273 48 319 60 364 36 412 43 455 28 503 52 545 32 608 17 650 8" />
                    <path className="expense-line" d="M0 145 C38 141 53 150 91 139 S145 147 182 133 228 140 273 130 319 136 364 121 412 132 455 112 503 124 545 105 608 112 650 97" />
                    <circle className="chart-point" cx="650" cy="8" r="4" />
                  </svg>
                  <div className="chart-months"><span>May</span><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span></div>
                </div>
              </div>
            </article>

            <article className="panel rooms-panel">
              <div className="panel-header">
                <div><h2>Room overview</h2><p>Your rooms at a glance</p></div>
                <button className="text-link" type="button" onClick={() => setActiveNav('Rooms')}>View all <span>→</span></button>
              </div>
              <div className="room-ring-row">
                <div className="room-ring"><div><strong>{roomCount}</strong><span>Total rooms</span></div></div>
                <div className="room-legend">
                  <div><i className="dot-occupied" /><span>Occupied</span><strong>{occupiedRoomCount}</strong></div>
                  <div><i className="dot-vacant" /><span>Vacant</span><strong>{availableRoomCount}</strong></div>
                  <div><i className="dot-reserved" /><span>Reserved</span><strong>{Math.max(0, roomCount - occupiedRoomCount - availableRoomCount)}</strong></div>
                </div>
              </div>
              <div className="vacancy-callout">
                <span className="vacancy-icon"><Icon name="door" size={17} /></span>
                <div><strong>{availableRoomCount} rooms available</strong><span>Ready for new tenants</span></div>
                <button type="button" aria-label="View available rooms" onClick={() => { setRoomFilter('Vacant'); setActiveNav('Rooms') }}>→</button>
              </div>
            </article>
          </section>

          <section className="bottom-grid">
            <article className="panel tenants-panel" id="tenants">
              <div className="panel-header tenant-panel-header">
                <div><h2>Recent rent payments</h2><p>Keep track of your tenants’ monthly rent</p></div>
                <button className="text-link" type="button" onClick={() => setActiveNav('Payments')}>View all <span>→</span></button>
              </div>
              <div className="table-scroll">
                <table>
                  <thead><tr><th>TENANT</th><th>ROOM</th><th>AMOUNT</th><th>DUE DATE</th><th>STATUS</th><th><span className="sr-only">More options</span></th></tr></thead>
                  <tbody>
                    {tenants.slice(0, 4).map((tenant) => (
                      <tr key={tenant.name}>
                        <td><div className="tenant-cell"><span className={`avatar tenant-avatar ${tenant.color}`}>{tenant.initials}</span><strong>{tenant.name}</strong></div></td>
                        <td>{tenant.room}</td>
                        <td className="amount-cell">{formatPeso(tenant.amount)}</td>
                        <td>{tenant.dueDate}</td>
                        <td><span className={`status-pill ${tenant.status.toLowerCase().replace(' ', '-')}`}><i />{tenant.status}</span></td>
                        <td><button className="icon-button row-more" aria-label={`More options for ${tenant.name}`} type="button" onClick={() => openModal({ type: 'payment', tenant })}><Icon name="dots" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="panel activity-panel">
              <div className="panel-header"><div><h2>Recent activity</h2><p>What’s been happening</p></div><button className="icon-button row-more" aria-label="Activity options" type="button" onClick={() => setActiveNav('Notifications')}><Icon name="dots" /></button></div>
              <div className="activity-list">
                <div className="activity-item"><span className="activity-icon activity-paid"><Icon name="receipt" size={16} /></span><div><strong>Rent payment received</strong><span>Sofia Reyes · Room 02</span></div><time>2h ago</time></div>
                <div className="activity-item"><span className="activity-icon activity-expense"><Icon name="plus" size={16} /></span><div><strong>New expense added</strong><span>Water bill · ₱1,250</span></div><time>Yesterday</time></div>
                <div className="activity-item"><span className="activity-icon activity-tenant"><Icon name="users" size={16} /></span><div><strong>Tenant moved in</strong><span>Ella Mendoza · Room 15</span></div><time>{sampleDate(-2)}</time></div>
              </div>
              <button className="activity-link" type="button" onClick={() => setActiveNav('Payments')}>See all activity <span>→</span></button>
            </article>
          </section>

          </> : activeNav === 'Rooms' ? <>
            <PageHeading
              eyebrow="PROPERTY MANAGEMENT"
              title="Rooms"
              description="See what’s occupied, available, or reserved across Boardly Residence."
              action={previewPlan === 'free' && dashboardData.rooms.length >= 5 ? <span className="basic-plan-note">Free room limit reached · <button className="text-link" type="button" onClick={exitOwnerPreview}>Compare plans</button></span> : <button className="button button-primary" type="button" onClick={() => openModal({ type: 'room' })}><Icon name="plus" size={17} /> Add a room</button>}
            />
            <section className="stats-grid section-stats" aria-label="Room summary">
              <article className="stat-card"><div className="stat-heading"><span>Total rooms</span><span className="stat-icon icon-blue"><Icon name="door" /></span></div><div className="stat-value">{roomCount}</div><div className="stat-foot">Across Boardly Residence</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Occupied</span><span className="stat-icon icon-green"><Icon name="users" /></span></div><div className="stat-value">{occupiedRoomCount}</div><div className="stat-foot"><span className="trend positive">{Math.round(occupiedRoomCount / roomCount * 100)}%</span><span>occupancy</span></div></article>
              <article className="stat-card"><div className="stat-heading"><span>Available</span><span className="stat-icon icon-lilac"><Icon name="door" /></span></div><div className="stat-value">{availableRoomCount}</div><div className="stat-foot">Ready for move-in</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Reserved</span><span className="stat-icon icon-amber"><Icon name="calendar" /></span></div><div className="stat-value">{Math.max(0, roomCount - occupiedRoomCount - availableRoomCount)}</div><div className="stat-foot">Awaiting move-in</div></article>
            </section>
            <section className="panel section-panel">
              <div className="panel-header section-panel-header">
                <div><h2>All rooms</h2><p>Room status and monthly rent at a glance</p></div>
                <label className="filter-select room-filter-select"><span className="sr-only">Filter rooms</span><select value={roomFilter} onChange={(event) => setRoomFilter(event.target.value)}><option>All rooms</option><option>Occupied</option><option>Vacant</option><option>Reserved</option></select><span className="room-filter-current" aria-hidden="true">{roomFilter}</span><Icon name="chevron" size={15} /></label>
              </div>
              <div className="room-card-grid">
                {visibleRooms.map((room) => (
                  <article className="room-card" key={room.name}>
                    <div className={`room-card-illustration room-illustration-${room.status.toLowerCase()}${room.imageUrl ? ' has-room-photo' : ''}`}>
                      {room.imageUrl && <img className="room-card-photo" src={room.imageUrl} alt="" onError={(event) => { const cover = event.currentTarget.parentElement; cover?.classList.remove('has-room-photo'); event.currentTarget.remove() }} />}
                      <span className="room-card-door"><Icon name="door" size={27} /></span>
                      <span className={`status-pill room-status ${room.status.toLowerCase()}`}><i />{room.status}</span>
                      <button className="room-card-reveal-toggle" type="button" aria-label={`View details for Room ${room.room_number}`} aria-expanded={expandedRoomName === room.name} onClick={() => { setRoomViewClosing(false); setExpandedRoomName(room.name) }}>
                        <span>Room {room.room_number}</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {visibleRooms.length === 0 && <p className="empty-state">No rooms match this filter.</p>}
              {visibleRooms.length > 0 && <div className="table-caption">Showing {visibleRooms.length} of {roomCount} rooms · {currentMonthLabel()}</div>}
            </section>

          </> : activeNav === 'Tenants' ? <>
            <PageHeading
              eyebrow="PEOPLE AT YOUR PROPERTY"
              title="Tenants"
              description="See each tenant’s room and current presence in one place."
              action={<button className="button button-primary" type="button" onClick={() => openModal({ type: 'tenant' })}><Icon name="plus" size={17} /> Add a tenant</button>}
            />
            <section className="stats-grid section-stats" aria-label="Tenant summary">
              <article className="stat-card"><div className="stat-heading"><span>Active tenants</span><span className="stat-icon icon-blue"><Icon name="users" /></span></div><div className="stat-value">{expectedTenantCount}</div></article>
              <article className="stat-card"><div className="stat-heading"><span>At boarding house</span><span className="stat-icon icon-green"><Icon name="building" /></span></div><div className="stat-value">{tenants.filter((tenant) => tenant.presence_status === 'at_property').length}</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Away</span><span className="stat-icon icon-amber"><Icon name="clock" /></span></div><div className="stat-value">{tenants.filter((tenant) => tenant.presence_status === 'away').length}</div></article>
              <article className="stat-card"><div className="stat-heading"><span>At home</span><span className="stat-icon icon-lilac"><Icon name="building" /></span></div><div className="stat-value">{tenants.filter((tenant) => tenant.presence_status === 'at_home').length}</div></article>
            </section>
            <section className="panel section-panel">
              <div className="panel-header section-panel-header">
                <div><h2>Tenant directory</h2></div>
                <label className="search-field"><Icon name="search" size={16} /><input type="search" value={tenantSearch} onChange={(event) => setTenantSearch(event.target.value)} placeholder="Search name or room" /></label>
              </div>
              <div className="table-scroll">
                <table className="directory-table">
                  <thead><tr><th>TENANT</th><th>ROOM</th><th>PRESENCE</th></tr></thead>
                  <tbody>{visibleTenants.map((tenant) => <tr key={tenant.name}><td><div className="tenant-cell"><span className={`avatar tenant-avatar ${tenant.color}`}>{tenant.initials}</span><strong>{tenant.name}</strong></div></td><td>{tenant.room}</td><td><div className="presence-choice-group preview-presence-group" role="group" aria-label={`Set presence for ${tenant.name}`}>{([['at_property', 'At boarding house'], ['away', 'Away'], ['at_home', 'At home']] as const).map(([value, label]) => <button className={`presence-choice${tenant.presence_status === value ? ' selected' : ''}`} type="button" key={value} aria-pressed={tenant.presence_status === value} onClick={() => updateTenant({ ...tenant, presence_status: value })}>{label}</button>)}</div></td></tr>)}</tbody>
                </table>
                {visibleTenants.length === 0 && <p className="empty-state">No tenants match “{tenantSearch}”. Try another name or room.</p>}
              </div>
              <div className="table-caption">Showing {visibleTenants.length} of {expectedTenantCount} active tenants</div>
            </section>

          </> : activeNav === 'Payments' ? <>
            <PageHeading
              eyebrow="RENT TRACKING"
              title="Payments"
              description={previewPlan === 'free' ? 'Record whether rent has been received for each tenant.' : 'Track rent received and follow up on payments that need attention.'}
              action={previewPlan === 'free' ? undefined : <button className="button button-secondary" type="button" onClick={downloadReport}><Icon name="download" size={16} /> Export report</button>}
            />
            <section className="stats-grid section-stats owner-payments-summary" aria-label="Payment summary">
              <article className="stat-card"><div className="stat-heading"><span>Collected</span><span className="stat-icon icon-green"><Icon name="receipt" /></span></div><div className="stat-value money">{formatPeso(collectedRent)}</div><div className="stat-foot">of {formatPeso(expectedRent)} expected this month</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Paid</span><span className="stat-icon icon-blue"><Icon name="users" /></span></div><div className="stat-value">{paidTenantCount} <span className="stat-unit">/ {expectedTenantCount}</span></div><div className="stat-foot">Tenants paid this month</div></article>
              {previewPlan !== 'free' && <><article className="stat-card"><div className="stat-heading"><span>Outstanding</span><span className="stat-icon icon-amber"><Icon name="clock" /></span></div><div className="stat-value money">{formatPeso(outstandingRent)}</div><div className="stat-foot">{formatPeso(pendingRent)} pending · {formatPeso(overdueRent)} overdue</div></article><article className="stat-card"><div className="stat-heading"><span>Overdue</span><span className="stat-icon icon-rose"><Icon name="clock" /></span></div><div className="stat-value">{tenants.filter((tenant) => tenant.status === 'Overdue').length}</div><div className="stat-foot">{formatPeso(overdueRent)} past due</div></article></>}
            </section>
            <section className="panel section-panel owner-payments-list">
              <div className="panel-header section-panel-header">
                <div><h2>{currentMonthLabel()} rent payments</h2><p>{previewPlan === 'free' ? 'Record whether rent has been received.' : 'Monthly due dates and payment status by tenant'}</p></div>
                <label className="filter-select"><span className="sr-only">Filter payments</span><select value={paymentFilter === 'Overdue' && previewPlan === 'free' ? 'All payments' : paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option>All payments</option><option>Paid</option><option>Due soon</option>{previewPlan !== 'free' && <option>Overdue</option>}</select><Icon name="chevron" size={15} /></label>
              </div>
              <div className="table-scroll">
                <table className="directory-table">
                  <thead><tr><th>TENANT</th><th>ROOM</th><th>RENT AMOUNT</th>{previewPlan !== 'free' && <th>DUE DATE</th>}<th>STATUS</th><th><span className="sr-only">More options</span></th></tr></thead>
                  <tbody>{visibleTenants.map((tenant) => { const basic = previewPlan === 'free' && tenant.status !== 'Paid'; const statusLabel = basic ? 'Not recorded' : tenant.status; return <tr key={tenant.name}><td><div className="tenant-cell"><span className={`avatar tenant-avatar ${tenant.color}`}>{tenant.initials}</span><strong>{tenant.name}</strong></div></td><td>{tenant.room}</td><td className="amount-cell">{formatPeso(tenant.amount)}</td>{previewPlan !== 'free' && <td>{formatDisplayDate(tenant.dueDate)}</td>}<td><span className={`status-pill ${basic ? 'due-soon' : tenant.status.toLowerCase().replace(' ', '-')}`}><i />{statusLabel}</span></td><td><button className="icon-button row-more" aria-label={`Options for ${tenant.name}'s payment`} type="button" onClick={() => openModal({ type: 'payment', tenant })}><Icon name="dots" /></button></td></tr> })}</tbody>
                </table>
                {visibleTenants.length === 0 && <p className="empty-state">No payments match this filter.</p>}
              </div>
            </section>
            <section className="panel section-panel preview-shared-receipts owner-payments-receipts">
              <div className="panel-header"><div><h2>Shared renter receipts</h2><p>Owner-recorded sample receipts also appear in the linked renter’s My payments view.</p></div><span className="demo-tag">{scopedPayments.length} sample receipts</span></div>
              {scopedPayments.length ? <div className="renter-payment-list">{[...scopedPayments].reverse().map((payment) => <article className="renter-payment-row" key={payment.id}><span className="payment-history-icon"><Icon name="receipt" size={17} /></span><div className="renter-payment-info"><strong>{payment.renterName}</strong><span>{payment.propertyName} · {payment.roomName} · {payment.period}</span><small>{payment.method} · {payment.paidAt}</small></div><strong className="renter-payment-amount">{formatPeso(payment.amount)}</strong><span className="request-status status-accepted">Recorded</span></article>)}</div> : <div className="empty-state"><strong>No sample receipts yet</strong><p>After a renter confirms move-in, mark their rent as paid to show the shared receipt here and in the renter preview.</p></div>}
            </section>

          </> : activeNav === 'Expenses' ? <>
            <PageHeading
              eyebrow="PROPERTY SPENDING"
              title="Expenses"
              description="Keep an eye on property costs and where your money goes."
              action={<button className="button button-primary" type="button" onClick={() => openModal({ type: 'expense' })}><Icon name="plus" size={17} /> Add an expense</button>}
            />
            <section className="stats-grid section-stats expense-stats" aria-label="Expense summary">
              <article className="stat-card"><div className="stat-heading"><span>Spent this month</span><span className="stat-icon icon-blue"><Icon name="chart" /></span></div><div className="stat-value money">{formatPeso(monthlyExpenses)}</div><div className="stat-foot">{currentMonthLabel()}</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Utilities</span><span className="stat-icon icon-amber"><Icon name="receipt" /></span></div><div className="stat-value money">{formatPeso(utilityExpenses)}</div><div className="stat-foot">Water, power &amp; internet</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Maintenance</span><span className="stat-icon icon-lilac"><Icon name="settings" /></span></div><div className="stat-value money">{formatPeso(maintenanceExpenses)}</div><div className="stat-foot">Repairs and supplies</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Est. net profit</span><span className="stat-icon icon-green"><Icon name="chart" /></span></div><div className="stat-value money">{formatPeso(expectedRent - monthlyExpenses)}</div><div className="stat-foot">After recorded expenses</div></article>
            </section>
            <section className="panel section-panel">
              <div className="panel-header section-panel-header">
                <div><h2>Recent expenses</h2><p>Recorded property costs</p></div>
                <label className="filter-select"><span className="sr-only">Filter expenses</span><select value={expenseFilter} onChange={(event) => setExpenseFilter(event.target.value)}><option>All categories</option><option>Utilities</option><option>Maintenance</option><option>Supplies</option></select><Icon name="chevron" size={15} /></label>
              </div>
              <div className="table-scroll">
                <table className="directory-table expense-table">
                  <thead><tr><th>EXPENSE</th><th>CATEGORY</th><th>DATE</th><th>AMOUNT</th><th><span className="sr-only">More options</span></th></tr></thead>
                  <tbody>{visibleExpenses.map((expense) => <tr key={expense.id}><td><div className="expense-name"><span className="expense-row-icon"><Icon name={expense.category === 'Utilities' ? 'receipt' : expense.category === 'Maintenance' ? 'settings' : 'users'} size={16} /></span><strong>{expense.item}</strong></div></td><td><span className={`category-pill category-${expense.category.toLowerCase()}`}>{expense.category}</span></td><td>{expense.date}</td><td className="amount-cell">{formatPeso(expense.amount)}</td><td><button className="icon-button row-more" aria-label={`Edit or delete ${expense.item}`} type="button" onClick={() => openModal({ type: 'expense', expense })}><Icon name="dots" /></button></td></tr>)}</tbody>
                </table>
              </div>
              <div className="table-caption">Showing {visibleExpenses.length} expenses · {currentMonthLabel()}</div>
            </section>
          </> : activeNav === 'My Property' ? <>
            <PageHeading
              eyebrow="YOUR BOARDING HOUSE"
              title="My Property"
              description="A clear overview of the place you manage and the details renters can see."
              action={<button className="button button-primary" type="button" onClick={() => openModal({ type: 'property' })}>Add another property</button>}
            />
            <section className="property-overview-grid">
              <article className="panel property-overview-card">
                <div className="property-overview-mark"><Icon name="building" size={26} /></div>
                <span className="detail-eyebrow">OWNER-MANAGED PROPERTY</span>
                <h2>{selectedPreviewProperty?.name ?? 'Boardly Residence'}</h2>
                <p>{selectedPreviewProperty?.address}, {selectedPreviewProperty?.barangay}, {selectedPreviewProperty?.city}, {selectedPreviewProperty?.province}</p>
                <div className="property-overview-facts"><span><strong>{roomCount}</strong><small>Total rooms</small></span><span><strong>{occupiedRoomCount}</strong><small>Occupied</small></span><span><strong>{availableRoomCount}</strong><small>Vacant</small></span></div>
                <button className="button button-secondary" type="button" onClick={() => setActiveNav('Property location')}><Icon name="settings" size={16} /> Edit property details</button>
              </article>
              <article className="panel property-overview-card house-details-card">
                <div className="panel-header"><div><h2>House details</h2><p>Rules and facilities in your property profile</p></div><Icon name="shield" /></div>
                <div className="property-rules-summary"><span><small>CURFEW</small><strong>{selectedPreviewProperty?.curfew ?? dashboardData.curfew}</strong></span><span><small>GENDER POLICY</small><strong>{selectedPreviewProperty?.genderPolicy ?? dashboardData.genderPolicy}</strong></span></div>
                <div className="listing-info-block"><div className="listing-info-heading"><Icon name="sparkles" size={15} /><strong>Amenities</strong></div><div className="amenity-chip-row">{(selectedPreviewProperty?.amenities ?? dashboardData.propertyAmenities).map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>)}</div></div>
              </article>
              {previewProperties.filter((property) => property.id !== selectedPreviewProperty?.id).map((property) => [<article className="panel property-overview-card property-overview-card-secondary" key={property.id}>
                <span className="detail-eyebrow">OWNER-MANAGED PROPERTY</span>
                <h2>{property.name}</h2>
                <p>{property.address}, {property.barangay}, {property.city}, {property.province} {property.postalCode}</p>
                <div className="property-overview-facts"><span><strong>{property.rooms.length}</strong><small>Total rooms</small></span><span><strong>0</strong><small>Occupied</small></span><span><strong>{property.rooms.length}</strong><small>Vacant</small></span></div>
                <div className="property-rules-summary"><span><small>CURFEW</small><strong>{property.curfew}</strong></span><span><small>GENDER POLICY</small><strong>{property.genderPolicy}</strong></span></div>
                <div className="amenity-chip-row">{property.amenities.length ? property.amenities.map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>) : <span className="property-empty-detail">No amenities added</span>}</div>
                <button className="button button-secondary" type="button" onClick={() => setActiveNav('Rooms')}>Manage rooms</button>
              </article>, <article className="panel property-overview-card house-details-card" key={`${property.id}-details`}>
                <div className="panel-header"><div><h2>House details</h2><p>Rules and facilities in your property profile</p></div><Icon name="shield" /></div>
                <div className="property-rules-summary"><span><small>CURFEW</small><strong>{property.curfew}</strong></span><span><small>GENDER POLICY</small><strong>{property.genderPolicy}</strong></span></div>
                <div className="listing-info-block"><div className="listing-info-heading"><Icon name="sparkles" size={15} /><strong>Amenities</strong></div><div className="amenity-chip-row">{property.amenities.length ? property.amenities.map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>) : <span className="property-empty-detail">No amenities added</span>}</div></div>
              </article>])}
            </section>
          </> : activeNav === 'Financial Overview' ? <>
            <PageHeading
              eyebrow="MONEY AT A GLANCE"
              title="Financial Overview"
              description="Compare income, expenses, and estimated profit across sample reporting periods."
              action={<label className="filter-select"><span className="sr-only">Financial period</span><select value={financialPeriod} onChange={(event) => setFinancialPeriod(event.target.value)}><option>This Month</option><option>Last Month</option><option>Last 3 Months</option></select><Icon name="chevron" size={15} /></label>}
            />
            <section className="stats-grid section-stats" aria-label="Financial summary">
              <article className="stat-card"><div className="stat-heading"><span>{financialPeriod === 'Last 3 Months' ? 'Income' : 'Monthly income'}</span><span className="stat-icon icon-green"><Icon name="receipt" /></span></div><div className="stat-value money">{formatPeso(financialSnapshot.income)}</div><div className="stat-foot">Expected rental income · {financialPeriod}</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Rent received</span><span className="stat-icon icon-blue"><Icon name="wallet" /></span></div><div className="stat-value money">{formatPeso(financialSnapshot.received)}</div><div className="stat-foot">Rent recorded for {financialPeriod.toLowerCase()}</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Expenses</span><span className="stat-icon icon-amber"><Icon name="chart" /></span></div><div className="stat-value money">{formatPeso(financialSnapshot.expenses)}</div><div className="stat-foot">{financialPeriod === 'This Month' ? `${expenses.length} recorded items` : 'Sample historical total'}</div></article>
              <article className="stat-card profit-card"><div className="stat-heading"><span>Estimated profit</span><span className="stat-icon icon-green"><Icon name="chart" /></span></div><div className="stat-value money">{formatPeso(financialSnapshot.income - financialSnapshot.expenses)}</div><div className="stat-foot">Income less recorded expenses</div></article>
            </section>
            <section className="panel section-panel">
              <div className="panel-header"><div><h2>Expense breakdown</h2><p>{financialPeriod === 'This Month' ? 'Recorded costs for this month' : 'Sample category estimates for this period'}</p></div><button className="text-link" type="button" onClick={() => setActiveNav('Expenses')}>Manage expenses <span>→</span></button></div>
              <div className="financial-expense-chart" role="list" aria-label={`Expense breakdown for ${financialPeriod}`}>
                {[...new Set(expenses.map((expense) => expense.category))].map((category) => {
                const currentAmount = expenses.filter((expense) => expense.category === category).reduce((total, expense) => total + expense.amount, 0)
                const amount = monthlyExpenses > 0 ? Math.round(financialSnapshot.expenses * currentAmount / monthlyExpenses) : 0
                const percentage = financialSnapshot.expenses > 0 ? Math.round(amount / financialSnapshot.expenses * 100) : 0
                return <div className="financial-expense-chart-row" role="listitem" key={category}>
                  <div className="financial-expense-chart-heading"><span><i className={`category-dot category-${category.toLowerCase()}`} />{category}</span><strong>{formatPeso(amount)}</strong></div>
                  <div className="financial-expense-track" aria-hidden="true"><span className={`financial-expense-bar category-${category.toLowerCase()}`} style={{ width: `${percentage}%` }} /></div>
                  <small>{percentage}% of expenses</small>
                </div>
              })}
              </div>
            </section>
          </> : activeNav === 'Vacancies' ? <>
            <PageHeading
              eyebrow="ROOM AVAILABILITY"
              title="Vacancies"
              description="See rooms ready for new tenants and update availability from one place."
              action={<button className="button button-primary" type="button" onClick={() => setActiveNav('Rooms')}><Icon name="door" size={16} /> Manage all rooms</button>}
            />
            <section className="stats-grid section-stats" aria-label="Vacancy summary">
              <article className="stat-card"><div className="stat-heading"><span>Available now</span><span className="stat-icon icon-lilac"><Icon name="door" /></span></div><div className="stat-value">{availableRoomCount}</div><div className="stat-foot">Ready for move-in</div></article>
              <article className="stat-card"><div className="stat-heading"><span>Monthly rent potential</span><span className="stat-icon icon-green"><Icon name="chart" /></span></div><div className="stat-value money">{formatPeso(rooms.filter((room) => room.status === 'Vacant').reduce((total, room) => total + room.rent, 0))}</div><div className="stat-foot">From vacant rooms in the list</div></article>
            </section>
            <section className="panel section-panel">
              <div className="panel-header vacancy-rooms-heading">
                <div><h2>Available rooms</h2><p>Review each room’s details and monthly rent.</p></div>
                <span className="vacancy-room-count">{availableRoomCount} available</span>
              </div>
              {availableRoomCount > 0 ? <div className="room-card-grid vacancy-room-grid">
                {rooms.filter((room) => room.status === 'Vacant').map((room) => <article className="room-card vacancy-room-card" key={room.name}>
                  <div className={`room-card-illustration room-illustration-vacant${room.imageUrl ? ' has-room-photo' : ''}`}>
                    {room.imageUrl && <img className="room-card-photo" src={room.imageUrl} alt={`${room.name} room`} onError={(event) => { event.currentTarget.parentElement?.classList.remove('has-room-photo'); event.currentTarget.remove() }} />}
                    <span className="room-card-door"><Icon name="door" size={27} /></span>
                    <span className="status-pill room-status vacant" aria-label="Room availability: available"><i />Available</span>
                  </div>
                  <div className="room-card-content vacancy-room-content">
                    <div className="room-card-title"><div><h3>{room.name}</h3><span>{room.type}</span></div></div>
                    <div className="vacancy-room-amenities"><span>AMENITIES</span><p>{room.amenities.join(' · ') || 'No amenities added'}</p></div>
                    <div className="vacancy-room-rent"><span>Monthly rent</span><strong>{formatPeso(room.rent)}</strong></div>
                    <button className="button button-primary vacancy-room-update" type="button" onClick={() => openModal({ type: 'room-status', room })}>Update room</button>
                  </div>
                </article>)}
              </div> : <div className="empty-state vacancy-empty-state"><span className="empty-icon"><Icon name="door" size={20} /></span><strong>No rooms are available right now</strong><p>Rooms marked vacant will appear here.</p></div>}
              {availableRoomCount > 0 && <p className="vacancy-alert"><Icon name="bell" size={16} /> You have {availableRoomCount} room{availableRoomCount === 1 ? '' : 's'} to fill. Make sure the listing details are up to date.</p>}
            </section>
          </> : activeNav === 'Listings' ? <>
            <PageHeading
              eyebrow="RENTER-FACING PROPERTY PROFILE"
              title="Listings"
              description="Manage the address, map pin, and details renters see on your listing."
            />
            <section className="panel listing-management-card">
              <div className="listing-management-art"><img src="/demo-properties/property-1.jpg" alt="Property exterior" /><span className="listing-cover-mark"><Icon name="building" size={26} /></span><span className="map-country-tag">Philippines</span></div>
              <div className="listing-management-content"><span className="detail-eyebrow">PROPERTY LISTING</span><h2>Boardly Residence</h2><p>{dashboardData.location.address}, {dashboardData.location.barangay}, {dashboardData.location.city}, {dashboardData.location.province}</p><div className="amenity-chip-row">{dashboardData.propertyAmenities.slice(0, 5).map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>)}</div><div className="listing-management-actions"><button className="button button-secondary" type="button" onClick={() => setActiveNav('Property location')}><Icon name="settings" size={16} /> Edit details</button></div></div>
            </section>
          </> : activeNav === 'Reports' ? <>
            <PageHeading
              eyebrow="PROPERTY PERFORMANCE"
              title="Reports"
              description="Review a simple snapshot of your boarding-house activity and export a demo report."
              action={<button className="button button-primary" type="button" onClick={downloadReport}><Icon name="download" size={16} /> Download report</button>}
            />
            <section className="stats-grid section-stats"><article className="stat-card"><div className="stat-heading"><span>Income</span><Icon name="receipt" /></div><div className="stat-value money">{formatPeso(expectedRent)}</div><div className="stat-foot">Expected this month</div></article><article className="stat-card"><div className="stat-heading"><span>Expenses</span><Icon name="chart" /></div><div className="stat-value money">{formatPeso(monthlyExpenses)}</div><div className="stat-foot">Recorded this month</div></article><article className="stat-card profit-card"><div className="stat-heading"><span>Estimated profit</span><Icon name="chart" /></div><div className="stat-value money">{formatPeso(expectedRent - monthlyExpenses)}</div><div className="stat-foot">Income minus expenses</div></article><article className="stat-card"><div className="stat-heading"><span>Occupancy</span><Icon name="door" /></div><div className="stat-value">{Math.round(occupiedRoomCount / roomCount * 100)}%</div><div className="stat-foot">{occupiedRoomCount} of {roomCount} rooms occupied</div></article></section>
          </> : activeNav === 'Notifications' ? <>
            <PageHeading
              eyebrow="UPDATES"
              title="Notifications"
              description="Keep track of owner tasks that may need a follow-up."
              action={<button className="button button-secondary" type="button" onClick={() => setNotificationRead(true)}><Icon name="check" size={16} /> Mark all as read</button>}
            />
            <section className="panel notification-list">
              {pendingRequests.length > 0 && <button className={`notification-row${notificationRead ? ' read' : ''}`} type="button" onClick={() => setActiveNav('Stay requests')}><span className="notification-row-icon"><Icon name="clock" /></span><span><strong>{pendingRequests.length} stay request{pendingRequests.length === 1 ? '' : 's'} awaiting review</strong><small>Review the renter details and respond to each request.</small></span><Icon name="chevron" size={16} /></button>}
              {previewPlan !== 'free' && tenants.filter((tenant) => tenant.status === 'Overdue').map((tenant) => <button className={`notification-row${notificationRead ? ' read' : ''}`} key={tenant.name} type="button" onClick={() => setActiveNav('Payments')}><span className="notification-row-icon alert"><Icon name="receipt" /></span><span><strong>Rent follow-up · {tenant.name}</strong><small>{formatPeso(tenant.amount)} · {tenant.room} · due {tenant.dueDate}</small></span><Icon name="chevron" size={16} /></button>)}
              {previewPlan === 'premium' && availableRoomCount > 0 && <button className={`notification-row${notificationRead ? ' read' : ''}`} type="button" onClick={() => setActiveNav('Vacancies')}><span className="notification-row-icon"><Icon name="door" /></span><span><strong>{availableRoomCount} room{availableRoomCount === 1 ? '' : 's'} currently vacant</strong><small>Review vacancy status and listing details.</small></span><Icon name="chevron" size={16} /></button>}
            </section>
          </> : activeNav === 'Owner profile' ? <>
            <PageHeading eyebrow="OWNER PROFILE" title="Owner profile" description="Your contact details and verification status." />
            <section className="panel profile-preview-card"><div className="avatar owner-avatar profile-preview-avatar">JD</div><div><div className="profile-preview-heading"><span className="detail-eyebrow">OWNER PROFILE</span><span className="profile-preview-sample-badge">Presentation sample</span></div><h2>Jamie Dela Cruz</h2><p>Property owner · Boardly Residence</p><dl className="connected-owner-profile-details"><div><dt>Account email</dt><dd>jamie.delacruz@example.com</dd></div><div><dt>Phone number</dt><dd>+63 917 000 0000</dd></div><div><dt>Verification status</dt><dd>Sample account · not verified</dd></div></dl><p className="profile-preview-sample-note">Fictional details for the panel presentation. No real owner information is shown.</p></div></section>
          </> : activeNav === 'Renter profile' && appMode === 'renter' ? <>
            <PageHeading eyebrow="RENTER ACCOUNT" title="Profile" description="Your renter profile for this workspace." />
            <section className="panel profile-preview-card renter-profile-card"><div className="avatar owner-avatar profile-preview-avatar">{renterName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')}</div><div><div className="profile-preview-heading"><span className="detail-eyebrow">RENTER PROFILE</span></div><h2>{renterName}</h2><p>Renter</p></div></section>
          </> : activeNav === 'Renter settings' && appMode === 'renter' ? <>
            <PageHeading eyebrow="RENTER PREFERENCES" title="Settings" description="Your renter workspace follows Boardly’s saved appearance." />
            <section className="panel settings-preview-card"><div className="settings-preview-row"><span><strong>Workspace appearance</strong><small>Theme and accent colors match the current Boardly appearance.</small></span><span className="appearance-preset-preview" style={{ background: `linear-gradient(145deg, ${appearance.backgroundColor}, color-mix(in srgb, ${appearance.backgroundColor} 72%, #28434c) 88%)` }}><i style={{ backgroundColor: appearance.accentColor }} /><i style={{ backgroundColor: appearance.accentColor, opacity: .35 }} /></span></div></section>
          </> : activeNav === 'Settings' ? <>
            <PageHeading eyebrow="WORKSPACE PREFERENCES" title="Settings" description="Choose colors that make your workspace comfortable to use." />
            <section className="panel settings-preview-card">
              <AppearanceSettings appearance={appearance} savedAppearance={savedAppearance} onChange={changeAppearance} onSave={saveAppearance} saveMessage={appearanceSaveMessage} />
              <div className="settings-preview-row"><span><strong>Property profile</strong><small>Manage public address and house rules.</small></span><button className="text-link" type="button" onClick={() => setActiveNav('Property location')}>Edit details →</button></div>
            </section>
          </> : activeNav === 'Property location' ? <>
            <PageHeading
              eyebrow="PUBLIC LISTING DETAILS"
              title="Property location"
              description="Set the exact address and map pin renters will see when they discover your rooms."
              action={<span className="public-location-badge"><Icon name="map" size={15} /> Preview location</span>}
            />
            <section className="location-editor-grid">
              <form className="panel location-form" onSubmit={savePropertyLocation}>
                <div className="panel-header"><div><h2>Address details</h2><p>Use a complete address in the Philippines.</p></div></div>
                <label>Street address<input required value={locationDraft.address} onChange={(event) => setLocationDraft({ ...locationDraft, address: event.target.value })} placeholder="House number and street" /></label>
                <div className="form-row">
                  <label>Barangay<input required value={locationDraft.barangay} onChange={(event) => setLocationDraft({ ...locationDraft, barangay: event.target.value })} placeholder="Barangay" /></label>
                  <label>City / municipality<input required value={locationDraft.city} onChange={(event) => setLocationDraft({ ...locationDraft, city: event.target.value })} placeholder="City" /></label>
                </div>
                <div className="form-row">
                  <label>Province<input required value={locationDraft.province} onChange={(event) => setLocationDraft({ ...locationDraft, province: event.target.value })} placeholder="Province" /></label>
                  <label>Postal code<input value={locationDraft.postalCode} onChange={(event) => setLocationDraft({ ...locationDraft, postalCode: event.target.value })} placeholder="Postal code" /></label>
                </div>
                <div className="coordinate-row">
                  <label>Latitude<input type="number" step="any" value={locationDraft.latitude} onChange={(event) => setLocationDraft({ ...locationDraft, latitude: Number(event.target.value) })} /></label>
                  <label>Longitude<input type="number" step="any" value={locationDraft.longitude} onChange={(event) => setLocationDraft({ ...locationDraft, longitude: Number(event.target.value) })} /></label>
                </div>
                <p className="form-hint">Click the map or drag the pin to set your exact public location. The preview fills the nearby city details automatically.</p>
                <div className="property-rules-editor">
                  <div className="property-rules-heading"><strong>Property amenities</strong><span>Shown to room seekers</span></div>
                  <div className="amenity-checkbox-grid">
                    {propertyAmenityOptions.map((amenity) => <label className="amenity-checkbox" key={amenity}>
                      <input
                        type="checkbox"
                        checked={propertyAmenitiesDraft.includes(amenity)}
                        onChange={(event) => setPropertyAmenitiesDraft((current) => event.target.checked
                          ? [...current, amenity]
                          : current.filter((item) => item !== amenity))}
                      />
                      <span>{amenity}</span>
                    </label>)}
                  </div>
                </div>
                <div className="form-row property-policy-fields">
                  <label>Curfew<select value={curfewDraft} onChange={(event) => setCurfewDraft(event.target.value)}><option>No curfew</option><option>9:00 PM</option><option>10:00 PM</option><option>11:00 PM</option><option>12:00 AM</option></select></label>
                  <label>Gender policy<select value={genderPolicyDraft} onChange={(event) => {
                    if (isGenderPolicy(event.target.value)) setGenderPolicyDraft(event.target.value)
                  }}><option>All genders</option><option>Men only</option><option>Women only</option><option>Separate rooms for men and women</option></select></label>
                </div>
                <p className="form-hint">Set clear house rules so renters know what to expect before requesting a stay.</p>
                <button className="button button-primary location-save-button" type="submit">Save</button>
              </form>
              <section className="panel location-map-panel">
                <div className="panel-header"><div><h2>Pin on the map</h2><p>Choose the boarding-house entrance or building.</p></div><span className="map-country-tag">Philippines</span></div>
                <PropertyMap
                  properties={[{
                    id: 'owner-location',
                    name: 'Boardly Residence',
                    address: `${locationDraft.address}, ${locationDraft.barangay}`,
                    city: `${locationDraft.city}, ${locationDraft.province}`,
                    latitude: locationDraft.latitude,
                    longitude: locationDraft.longitude,
                  }]}
                  center={[locationDraft.latitude, locationDraft.longitude]}
                  editable
                  onPositionChange={([latitude, longitude]) => setLocationDraft(getLocationDetailsFromMap(latitude, longitude))}
                />
                <div className="map-address-caption"><span className="map-address-icon"><Icon name="map" size={16} /></span><span><strong>{locationDraft.address}</strong><small>{locationDraft.barangay}, {locationDraft.city}, {locationDraft.province}</small></span></div>
              </section>
            </section>
          </> : activeNav === 'Find a room' ? <>
            <PageHeading
              eyebrow="ROOMS ACROSS THE PHILIPPINES"
              title="Find a place to call home"
              description="Search by city, barangay, province, or postal code. Listing pins and addresses are shown publicly."
            />
            <section className="discovery-layout">
              <div className="discovery-results">
                <label className="listing-search">
                  <Icon name="search" size={18} />
                  <input aria-label="Search Philippine locations" value={listingSearch} onChange={(event) => { setListingSearch(event.target.value); setSelectedListingId(''); setRequestRoom('') }} placeholder="Try Cebu City, Makati, or a barangay" />
                  {listingSearch && <button type="button" aria-label="Clear search" onClick={() => setListingSearch('')}>×</button>}
                </label>
                <details className="requirements-panel" open>
                  <summary><span><strong>Room requirements</strong><small>Filter by your budget, room type, amenities, and house rules.</small></span><Icon name="chevron" size={16} /></summary>
                  <div className="requirements-fields">
                    <label>Maximum monthly rent<input type="number" min="0" step="500" value={maxBudget} onChange={(event) => setMaxBudget(event.target.value)} placeholder="Any budget" /></label>
                    <label>Room type<select value={desiredRoomType} onChange={(event) => setDesiredRoomType(event.target.value)}><option>Any type</option><option>Single</option><option>Shared</option></select></label>
                    <label>House policy<select value={preferredGenderPolicy} onChange={(event) => setPreferredGenderPolicy(event.target.value)}><option>Any policy</option><option>Men only</option><option>Women only</option><option>Separate rooms for men and women</option></select></label>
                    <label>Latest acceptable curfew<select value={latestCurfew} onChange={(event) => setLatestCurfew(event.target.value)}><option>Any curfew</option><option value="No curfew">No curfew only</option><option>9:00 PM</option><option>10:00 PM</option><option>11:00 PM</option><option>12:00 AM</option></select></label>
                  </div>
                  <div className="requirements-amenities">
                    <strong>Must-have amenities</strong>
                    <div className="requirements-chip-list">
                      {renterAmenityOptions.map((amenity) => <label className={`requirement-chip${requiredAmenities.includes(amenity) ? ' selected' : ''}`} key={amenity}>
                        <input
                          type="checkbox"
                          checked={requiredAmenities.includes(amenity)}
                          onChange={(event) => setRequiredAmenities((current) => event.target.checked
                            ? [...current, amenity]
                            : current.filter((item) => item !== amenity))}
                        />
                        {amenity}
                      </label>)}
                    </div>
                  </div>
                  <button className="clear-requirements-button" type="button" onClick={clearRoomRequirements}>Clear requirements</button>
                </details>
                <div className="listing-results-heading"><strong>{filteredListings.length} boarding houses</strong><span>available to explore</span></div>
                {publicListingsLoading && <div className="empty-state"><span className="empty-icon"><Icon name="clock" size={20} /></span><strong>Loading live listings…</strong><p>Checking the public listing API for available rooms.</p></div>}
                {!publicListingsLoading && publicListingsError && <div className="empty-state"><span className="empty-icon"><Icon name="shield" size={20} /></span><strong>Live listing unavailable</strong><p>{publicListingsError}</p><button className="button button-secondary" type="button" onClick={() => void refreshPublicListings()}>Try again</button></div>}
                {!publicListingsLoading && !publicListingsError && filteredListings.length ? filteredListings.map((listing) => (
                  <button
                    className={`listing-card${selectedListingId === listing.id ? ' selected' : ''}`}
                    type="button"
                    key={listing.id}
                    onClick={() => {
                      setSelectedListingId(listing.id)
                      setRequestRoom('')
                    }}
                  >
                    <span className={`listing-cover listing-cover-${listing.id}${listing.imageUrl ? ' has-photo' : ''}`}>
                      {listing.imageUrl && <img className="listing-cover-photo" src={listing.imageUrl} alt={`${listing.name} property`} onError={(event) => { event.currentTarget.parentElement?.classList.remove('has-photo'); event.currentTarget.remove() }} />}
                      <span className="listing-cover-mark"><Icon name="door" size={21} /></span>
                      <span className="listing-available">{listing.rooms.length} available</span>
                    </span>
                    <span className="listing-card-body">
                      <span className="listing-card-title"><strong>{listing.name}</strong><span>₱{listing.rooms.length ? Math.min(...listing.rooms.map((room) => room.rent)).toLocaleString('en-PH') : '—'}<small>/mo</small></span></span>
                      <span className="listing-location-line"><Icon name="map" size={13} />{listing.barangay}, {listing.city}</span>
                      <span className="listing-card-meta">{listing.rooms.length ? `${listing.rooms.length} room options` : 'No rooms currently available'} <span>·</span> Owner: {listing.owner}</span>
                      <span className="amenity-chip-row">{listing.amenities.slice(0, 3).map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>)}{listing.amenities.length > 3 && <span className="amenity-chip more-amenities">+{listing.amenities.length - 3}</span>}</span>
                    </span>
                  </button>
                )) : !publicListingsLoading && !publicListingsError ? <div className="empty-state"><span className="empty-icon"><Icon name="search" size={20} /></span><strong>No matching places yet</strong><p>Try a city or province such as Cebu, Makati, or Davao.</p></div> : null}
              </div>
              <div className="discovery-map-column">
                <section className="panel discovery-map-panel">
                  <div className="panel-header"><div><h2>Explore the map</h2><p>Open a pin to view a property.</p></div><span className="map-country-tag">Philippines</span></div>
                  <PropertyMap
                    properties={filteredListings.map((listing) => ({
                      id: listing.id,
                      name: listing.name,
                      address: listing.address,
                      city: `${listing.city}, ${listing.province}`,
                      latitude: listing.latitude,
                      longitude: listing.longitude,
                      price: listing.rooms.length ? Math.min(...listing.rooms.map((room) => room.rent)) : undefined,
                    }))}
                    selectedId={selectedListingId}
                    center={selectedListing
                      ? [selectedListing.latitude, selectedListing.longitude]
                      : searchedCityCenter
                        ? searchedCityCenter
                      : filteredListings.length === 1
                        ? [filteredListings[0].latitude, filteredListings[0].longitude]
                        : [12.8797, 121.774]}
                    zoom={selectedListing ? 13 : searchedCityCenter ? 12 : filteredListings.length === 1 ? 12 : 5}
                    bounds={selectedListing || searchedCityCenter || filteredListings.length < 2 ? undefined : filteredListings.map((listing) => [listing.latitude, listing.longitude])}
                    restrictToPhilippines
                    onSelect={(id) => {
                      setSelectedListingId(id)
                      setRequestRoom('')
                    }}
                  />
                  <p className="map-attribution-note">Map tiles © OpenStreetMap contributors</p>
                </section>
                {!selectedListing && <section className="panel renter-property-empty"><span className="empty-icon"><Icon name="door" size={20} /></span><strong>Choose a boarding house</strong><p>Select a property from the results or map to see all of its available rooms.</p></section>}
                {selectedListing && <section className="panel listing-detail-panel renter-property-review-card">
                  <div className="listing-detail-heading"><div><span className="detail-eyebrow">BOARDING HOUSE</span><h2>{selectedListing.name}</h2></div><button className="renter-back-to-results" type="button" onClick={() => { setSelectedListingId(''); setRequestRoom('') }}>Back to properties</button></div>
                  {selectedListing.imageUrl && <figure className="listing-detail-photo-wrap"><img className="listing-detail-photo" src={selectedListing.imageUrl} alt={`${selectedListing.name} property photo`} onError={(event) => { event.currentTarget.parentElement?.remove() }} /><figcaption>Property photo</figcaption></figure>}
                  <p className="listing-description">{selectedListing.description}</p>
                  <div className="exact-address"><Icon name="map" size={16} /><span><strong>{selectedListing.address}</strong><small>{selectedListing.barangay}, {selectedListing.city}, {selectedListing.province} {selectedListing.postalCode}</small></span></div>
                  <div className="listing-info-block">
                    <div className="listing-info-heading"><Icon name="sparkles" size={15} /><strong>House amenities</strong></div>
                    <div className="amenity-chip-row">{selectedListing.amenities.length
                      ? selectedListing.amenities.map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>)
                      : <span className="detail-empty-value">No amenities listed yet</span>}</div>
                  </div>
                  <div className="property-policy-summary">
                    <span><small>CURFEW</small><strong>{selectedListing.curfew}</strong></span>
                    <span><small>GENDER POLICY</small><strong>{selectedListing.genderPolicy}</strong></span>
                  </div>
                  <div className="listing-detail-divider" />
                  <div className="renter-room-selection-heading"><div><h3>Available rooms</h3><p>Choose a room in this boarding house to see its details.</p></div><span>{selectedListing.rooms.length} available</span></div>
                  {selectedListing.rooms.length ? <div className="renter-room-choices" role="group" aria-label={`Available rooms at ${selectedListing.name}`}>
                    {selectedListing.rooms.map((room) => <button className={`renter-room-choice${requestRoom === room.name ? ' selected' : ''}`} type="button" key={room.name} aria-pressed={requestRoom === room.name} onClick={() => { setRequestRoom(room.name); setFocusedRenterRoom({ room, propertyName: selectedListing.name }) }}>
                      {room.imageUrl ? <img src={room.imageUrl} alt="" onError={(event) => { event.currentTarget.remove() }} /> : <span className="renter-room-choice-icon"><Icon name="door" size={20} /></span>}
                      <span className="renter-room-choice-copy"><strong>{room.roomNumber ? `Room ${room.roomNumber}` : room.name}</strong><small>{room.bedCount ? (room.bedCount === 1 ? 'Single occupancy' : `${room.bedCount}-bed shared room`) : room.roomType === 'shared' ? 'Shared room' : 'Private room'}{room.roomStyle === 'studio' ? ' · Studio' : ''}{room.bathroomAccess ? ` · ${room.bathroomAccess === 'private' ? 'Private' : 'Shared'} bathroom` : ''}</small>{room.amenities.length > 0 && <small>{room.amenities.slice(0, 3).join(' · ')}</small>}</span>
                      <span className="renter-room-choice-price"><strong>₱{room.rent.toLocaleString('en-PH')}</strong><small>/month</small></span>
                    </button>)}
                  </div> : <div className="unavailable-note">This property has no available room options right now.</div>}
                  {selectedListingRoom && <>
                    {selectedListingRoom.imageUrl && <figure className="listing-detail-photo-wrap room-detail-photo-wrap"><img className="listing-detail-photo" src={selectedListingRoom.imageUrl} alt={`${selectedListingRoom.name} room photo`} onError={(event) => { event.currentTarget.parentElement?.remove() }} /><figcaption>Selected room photo</figcaption></figure>}
                    <div className="room-amenity-summary"><strong>Room amenities</strong><div className="amenity-chip-row">{selectedListingRoom.amenities.length
                      ? selectedListingRoom.amenities.map((amenity) => <span className="amenity-chip" key={amenity}>{amenity}</span>)
                      : <span className="detail-empty-value">No room amenities listed</span>}</div></div>
                  </>}
                  {selectedListingRoom && <>
                  <div className="listing-detail-divider" />
                  <div className="listing-detail-heading"><div><h3>Request this room</h3><p>The owner will review your request before you become a tenant.</p></div></div>
                  <form className="stay-request-form" onSubmit={submitStayRequest}>
                    <label>Sample renter<input required value={renterName} disabled aria-label="Fictional sample renter" /></label>
                    <label>Phone number <span className="optional-label">not collected in preview</span><input type="tel" disabled placeholder="Not collected in this preview" /></label>
                    <label>Note to owner <span className="optional-label">sample text only</span><textarea rows={2} value={requestMessage} onChange={(event) => setRequestMessage(event.target.value)} placeholder="Use fictional text in this preview" /></label>
                      <div className="listing-detail-actions">
                      <button className="button button-secondary" type="button" onClick={() => startConversation(selectedListing, renterName)}><Icon name="message" size={15} /> Message owner</button>
                      <button className="button button-primary" type="submit">Request this room</button>
                    </div>
                  </form>
                  </>}
                </section>}
              </div>
            </section>
          </> : activeNav === 'My stay' ? <>
            <PageHeading
              eyebrow="YOUR APPROVED ROOM"
              title="My stay"
              description="Review an accepted sample request and confirm the preview move-in state. No live account data is used."
            />
            <section className="my-stays-list">
              {acceptedRenterRequests.length ? acceptedRenterRequests.map((request) => {
                const tenant = tenants.find((item) => item.name.toLowerCase() === request.renterName.toLowerCase() && item.room === request.roomName)
                const ownerRecordedPaid = scopedPayments.some((payment) => payment.requestId === request.id && payment.period === currentPeriod)
                  || tenant?.status === 'Paid'
                const demoReceiptThisPeriod = renterDemoReceipts.find((receipt) => receipt.requestId === request.id && receipt.period === currentPeriod)
                const paidThisPeriod = ownerRecordedPaid || Boolean(demoReceiptThisPeriod)
                return <article className="panel my-stay-card" key={request.id}>
                  <div className="my-stay-main">
                    <span className="my-stay-room-icon"><Icon name="door" size={20} /></span>
                    <div><span className="detail-eyebrow">APPROVED STAY</span><h2>{request.propertyName}</h2><p>{request.roomName} · {request.movedIn ? 'Move-in confirmed' : 'Confirm after you have moved in'}</p></div>
                    <span className="request-status status-accepted">Confirmed</span>
                  </div>
                  <div className="my-stay-details">
                    <span><small>MONTHLY RENT</small><strong>{formatPeso(request.monthlyRent)}</strong></span>
                    <span><small>PAYMENT DUE</small><strong>{request.movedIn ? tenant?.dueDate ?? 'Contact your owner' : 'Confirm move-in first'}</strong></span>
                    <span><small>PAYMENT STATUS</small><strong className={`my-stay-payment-state${paidThisPeriod ? ' paid' : ''}`}>{demoReceiptThisPeriod ? `Demo receipt · ${currentPeriod}` : ownerRecordedPaid ? `Paid · ${currentPeriod}` : request.movedIn ? tenant?.status ?? 'Due soon' : 'Not available yet'}</strong></span>
                  </div>
                  <div className="my-stay-actions">
                    <button className="button button-secondary" type="button" onClick={() => {
                      const listing = mapListings.find((item) => item.id === request.propertyId)
                      if (listing) startConversation(listing, renterName)
                    }}><Icon name="message" size={15} /> Message owner</button>
                    {!request.movedIn
                      ? <button className="button button-primary" type="button" onClick={() => confirmMoveIn(request)}><Icon name="check" size={15} /> Confirm sample move-in</button>
                      : demoReceiptThisPeriod
                      ? <button className="button button-secondary" type="button" onClick={() => setDemoPaymentDialog({ request, receipt: demoReceiptThisPeriod })}><Icon name="receipt" size={15} /> View synthetic receipt</button>
                      : ownerRecordedPaid
                      ? <span className="rent-paid-confirmation"><Icon name="check" size={15} /> Payment recorded</span>
                      : <button className="button button-primary simulate-payment-button" type="button" onClick={() => payRent(request)}><Icon name="wallet" size={15} /> View payment options</button>}
                  </div>
                </article>
              }) : <div className="panel empty-state my-stay-empty"><span className="empty-icon"><Icon name="door" size={20} /></span><strong>No confirmed sample stay</strong><p>This fictional demo has no confirmed stay. Requests and payment options are unavailable because no backend is connected.</p><button className="button button-primary" type="button" onClick={() => setActiveNav('My requests')}>View sample requests</button></div>}
            </section>
          </> : activeNav === 'My payments' ? <>
            <PageHeading
              eyebrow="RENT PAYMENT HISTORY"
              title="My payments"
              description="Review owner-recorded sample payments and synthetic payment receipts from this preview."
              action={<span className="demo-tag">{renterPayments.length + renterDemoReceipts.length} sample entries</span>}
            />
            <section className="panel renter-payments-panel">
              {renterPayments.length || renterDemoReceipts.length ? <div className="renter-payment-list">
                {[...renterPayments].reverse().map((payment) => <article className="renter-payment-row" key={payment.id}>
                <span className="payment-history-icon"><Icon name="receipt" size={17} /></span>
                <div className="renter-payment-info"><strong>{payment.propertyName}</strong><span>{payment.roomName} · {payment.period}</span><small>{payment.method} · {payment.paidAt}</small></div>
                <strong className="renter-payment-amount">{formatPeso(payment.amount)}</strong>
                <span className="request-status status-accepted">Paid</span>
                </article>)}
                {[...renterDemoReceipts].reverse().map((receipt) => <article className="renter-payment-row" key={receipt.id}>
                  <span className="payment-history-icon"><Icon name="receipt" size={17} /></span>
                  <div className="renter-payment-info"><strong>{receipt.propertyName}</strong><span>{receipt.roomName} · {receipt.period}</span><small>Synthetic demo receipt {receipt.receiptNumber} · {receipt.method} · {receipt.paidAt}</small></div>
                  <strong className="renter-payment-amount">{formatPeso(receipt.amount)}</strong>
                  <span className="request-status status-pending">Demo</span>
                </article>)}
              </div> : <div className="empty-state"><span className="empty-icon"><Icon name="receipt" size={20} /></span><strong>No sample receipts yet</strong><p>Owner-recorded sample receipts and synthetic renter demo receipts will appear here. This preview does not process payments.</p><button className="button button-primary" type="button" onClick={() => setActiveNav(acceptedRenterRequests.length ? 'My stay' : 'Find a room')}>{acceptedRenterRequests.length ? 'Go to My stay' : 'Find a room'}</button></div>}
            </section>
          </> : activeNav === 'Stay requests' || activeNav === 'My requests' ? <>
            <PageHeading
              eyebrow={activeNav === 'Stay requests' ? 'RENTER INQUIRIES' : 'YOUR ROOM APPLICATIONS'}
              title={activeNav === 'Stay requests' ? 'Stay requests' : 'My requests'}
              description={activeNav === 'Stay requests' ? 'Review fictional sample requests and try the owner workflow. Changes stay in this page preview.' : 'Review your fictional sample requests. You can create a sample request from Find a room.'}
              action={<span className="request-count-badge">{appMode === 'owner' ? pendingRequests.length : dashboardData.requests.filter((request) => request.renterName.toLowerCase() === renterName.toLowerCase()).length} {appMode === 'owner' ? 'awaiting review' : 'applications'}</span>}
            />
            <section className="panel request-list-panel">
              {(appMode === 'owner' ? dashboardData.requests : dashboardData.requests.filter((request) => request.renterName.toLowerCase() === renterName.toLowerCase())).length ? (
                <div className="request-list">
                  {(appMode === 'owner' ? dashboardData.requests : dashboardData.requests.filter((request) => request.renterName.toLowerCase() === renterName.toLowerCase())).map((request) => (
                    <article className="request-card" key={request.id}>
                      <div className={`avatar request-avatar ${request.status === 'Accepted' ? 'mint' : 'blue'}`}>{request.renterName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div>
                      <div className="request-card-main">
                        <div className="request-card-title"><div><h2>{appMode === 'owner' ? request.renterName : request.propertyName}</h2><p>{appMode === 'owner' ? `Requested ${request.propertyName} · ${request.roomName}` : `${request.roomName} · ${request.propertyName}`}</p></div><span className={`request-status status-${request.status.toLowerCase()}`}>{request.status}</span></div>
                        {appMode === 'owner' && <p className="request-rent">{request.renterPhone || 'No phone number provided'} <span>·</span> ₱{request.monthlyRent.toLocaleString('en-PH')}/month</p>}
                        {request.message && <p className="request-note">“{request.message}”</p>}
                        <div className="request-card-footer"><span>Sent {request.createdAt}</span>
                          {appMode === 'owner' && request.status === 'Pending' && <div><button className="request-decline-button" type="button" onClick={() => updateStayRequest(request, 'Declined')}>Decline sample</button><button className="button button-primary request-accept-button" type="button" onClick={() => updateStayRequest(request, 'Accepted')}><Icon name="check" size={15} /> Accept sample</button></div>}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : <div className="empty-state"><span className="empty-icon"><Icon name="clock" size={20} /></span><strong>{appMode === 'owner' ? 'No sample stay requests' : 'No sample applications'}</strong><p>{appMode === 'owner' ? 'This fictional sample workspace has no requests. New requests cannot be received without a backend.' : 'This fictional sample has no applications. Room requests cannot be submitted without a backend.'}</p>{appMode === 'renter' && <button className="button button-primary" type="button" onClick={() => setActiveNav('Find a room')}>Browse sample rooms</button>}</div>}
            </section>
          </> : activeNav === 'Messages' ? <>
            <PageHeading
              eyebrow={appMode === 'owner' ? 'RENTER CONVERSATIONS' : 'YOUR CONVERSATIONS'}
              title="Messages"
              description="Talk with renters and property owners about availability, visits, and stay requests."
            />
            <section className="panel messages-panel">
              <div className="conversation-list">
                <div className="conversation-list-heading"><strong>Conversations</strong><span>{appMode === 'owner' ? dashboardData.conversations.length : dashboardData.conversations.filter((conversation) => conversation.renterName.toLowerCase() === renterName.toLowerCase()).length}</span></div>
                {(appMode === 'owner' ? dashboardData.conversations : dashboardData.conversations.filter((conversation) => conversation.renterName.toLowerCase() === renterName.toLowerCase())).map((conversation) => {
                  const lastMessage = conversation.messages[conversation.messages.length - 1]
                  return <button className={`conversation-item${activeConversationId === conversation.id ? ' active' : ''}`} type="button" key={conversation.id} onClick={() => setActiveConversationId(conversation.id)}>
                    <span className="conversation-avatar">{(appMode === 'owner' ? conversation.renterName : conversation.propertyName).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
                    <span className="conversation-preview"><strong>{appMode === 'owner' ? conversation.renterName : conversation.propertyName}</strong><small>{lastMessage?.text ?? 'Start the conversation'}</small><small className="conversation-property">{conversation.propertyName}</small></span>
                  </button>
                })}
                {dashboardData.conversations.length === 0 && <p className="conversation-empty">Conversations with property owners and renters will show up here.</p>}
              </div>
              <div className="conversation-thread">
                {activeConversation ? <>
                  <div className="thread-heading"><span className="conversation-avatar">{(appMode === 'owner' ? activeConversation.renterName : activeConversation.propertyName).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><span><strong>{appMode === 'owner' ? activeConversation.renterName : activeConversation.propertyName}</strong><small>{activeConversation.propertyName}</small></span></div>
                  <div className="thread-messages">
                    {activeConversation.messages.length ? activeConversation.messages.map((message) => <div className={`message-row${(appMode === 'renter' && message.sender === 'renter') || (appMode === 'owner' && message.sender === 'owner') ? ' mine' : ''}`} key={message.id}><span className="message-sender">{message.sender === 'renter' ? activeConversation.renterName : 'Jamie · Owner'}</span><p>{message.text}</p><small>{message.sentAt}</small></div>) : <div className="thread-welcome"><span className="thread-welcome-icon"><Icon name="message" size={18} /></span><strong>Start a conversation</strong><p>Ask about room availability, the property, or arranging a visit.</p></div>}
                  </div>
                  <form className="message-composer" onSubmit={sendConversationMessage}><input value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} aria-label="Write a sample message" placeholder="Write fictional sample text…" /><button className="button button-primary" type="submit" disabled={!messageDraft.trim()} aria-label="Send sample message"><Icon name="send" size={16} /></button></form>
                </> : <div className="thread-empty"><span className="empty-icon"><Icon name="message" size={20} /></span><strong>Select a conversation</strong><p>Choose a thread to read and send messages.</p></div>}
              </div>
            </section>
          </> : null}
          </div>

          <footer className="dashboard-footer"><span>Made for better living</span><span>Boardly · {appMode === 'owner' ? 'Owner dashboard' : 'Room finder preview'}</span></footer>
        </div>
        {modal && !(focusedRoomEditing && modal.type === 'room-status') && <div className="modal-backdrop">
          <section className={`modal-card${modal.type === 'room' ? ' add-room-modal-card' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div className="modal-heading">
              <div>
                <span className="modal-eyebrow">MAPLE HOUSE</span>
                <h2 id="modal-title">
                  {modal.type === 'property' ? 'Add another property' : modal.type === 'tenant' ? 'Add a tenant' : modal.type === 'room' ? 'Add a room' : modal.type === 'expense' ? modal.expense ? 'Edit expense' : 'Add an expense' : modal.type === 'payment' ? 'Record rent payment' : 'Edit room details'}
                </h2>
              </div>
              <button className="modal-close" type="button" aria-label="Close dialog" onClick={closeModal}>×</button>
            </div>
            <form className="modal-form" onSubmit={submitModal}>
              {modal.type === 'property' && <>
                <p className="form-hint">Add a second boarding house while keeping its details separate from Boardly Residence.</p>
                <label>Property name<input name="propertyName" autoFocus required placeholder="e.g. Sunrise Boarding House" /></label>
                <label>Address<input name="propertyAddress" required placeholder="House number and street" /></label>
                <div className="form-row">
                  <label>Barangay<input name="propertyBarangay" required placeholder="Barangay" /></label>
                  <label>City / municipality<input name="propertyCity" required placeholder="City" /></label>
                </div>
                <div className="form-row">
                  <label>Province<input name="propertyProvince" required placeholder="Province" /></label>
                  <label>Postal code<input name="propertyPostalCode" required placeholder="Postal code" /></label>
                </div>
                <div className="form-row">
                  <label>Curfew<select name="propertyCurfew" defaultValue="No curfew"><option>No curfew</option><option>9:00 PM</option><option>10:00 PM</option><option>11:00 PM</option><option>12:00 AM</option></select></label>
                  <label>Gender policy<select name="propertyGenderPolicy" defaultValue="All genders"><option>All genders</option><option>Men only</option><option>Women only</option><option>Separate rooms for men and women</option></select></label>
                </div>
                <fieldset className="amenity-fieldset">
                  <legend>Property amenities</legend>
                  <div className="amenity-checkbox-grid">
                    {propertyAmenityOptions.map((amenity) => <label className="amenity-checkbox" key={amenity}><input type="checkbox" name="propertyAmenities" value={amenity} /><span>{amenity}</span></label>)}
                  </div>
                </fieldset>
              </>}
              {modal.type === 'tenant' && <>
                <label>Tenant name<input name="name" autoFocus required placeholder="e.g. Alex Rivera" /></label>
                <label>Assign vacant room<select name="room" required defaultValue=""><option value="" disabled>Select a room</option>{rooms.filter((room) => room.status === 'Vacant').map((room) => <option key={room.name} value={room.name}>Room {room.room_number} · {room.name}</option>)}</select></label>
                <fieldset className="presence-modal-field"><legend>Current presence</legend><div className="presence-choice-group" role="radiogroup" aria-label="Choose tenant presence">{([['at_property', 'At boarding house'], ['away', 'Away'], ['at_home', 'At home']] as const).map(([value, label]) => <label className="presence-radio" key={value}><input type="radio" name="presenceStatus" value={value} required /><span>{label}</span></label>)}</div></fieldset>
              </>}
              {modal.type === 'room' && <>
                <label>Room name<input name="name" autoFocus required placeholder="e.g. Twin room" /></label>
                <label>Room number<input name="roomNumber" required placeholder="e.g. 101" maxLength={32} /></label>
                <div className="demo-room-photo-field">
                  <span className="demo-room-photo-label">Room photo</span>
                  <label className={`demo-room-photo-picker${roomPhotoDraftUrl ? ' has-image' : ''}`} htmlFor="demo-room-photo">
                    {roomPhotoDraftUrl ? <img src={roomPhotoDraftUrl} alt="Selected room photo preview" /> : <span className="demo-room-photo-icon" aria-hidden="true"><Icon name="plus" size={20} /></span>}
                    <span className="demo-room-photo-copy"><strong>{roomPhotoDraft ? roomPhotoDraft.name : 'Upload a photo for this room'}</strong><small>{roomPhotoDraft ? 'Photo ready to add to this room.' : 'Choose a clear image of the room.'}</small></span>
                    <span className="demo-room-photo-button">{roomPhotoDraft ? 'Change photo' : 'Browse photos'}</span>
                    <input id="demo-room-photo" name="roomPhoto" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { setRoomPhotoDraft(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = '' }} />
                  </label>
                  <small className="demo-room-photo-help">JPEG, PNG, or WebP · up to 5 MB</small>
                </div>
                <label>Beds in this room<input name="bedCount" type="number" min="1" max="100" step="1" required defaultValue="1" /><small>One bed makes a private room; two or more makes it a shared room.</small></label>
                <div className="form-row">
                  <label>Room style<select name="roomStyle" defaultValue="standard"><option value="standard">Standard</option><option value="studio">Studio</option></select></label>
                  <label>Bathroom access<select name="bathroomAccess" defaultValue="shared"><option value="shared">Shared bathroom</option><option value="private">Private bathroom</option></select></label>
                  <label>Monthly rent<input name="amount" type="number" min="1" step="1" required placeholder="6500" /></label>
                </div>
                <fieldset className="amenity-fieldset">
                  <legend>Room amenities <span>optional</span></legend>
                  <div className="amenity-checkbox-grid">
                    {roomAmenityOptions.map((amenity) => <label className="amenity-checkbox" key={amenity}><input type="checkbox" name="roomAmenities" value={amenity} /><span>{amenity}</span></label>)}
                  </div>
                </fieldset>
                <p className="form-hint">New rooms are added as vacant and ready to rent.</p>
              </>}
              {modal.type === 'expense' && <>
                <label>Expense name<input name="item" autoFocus required defaultValue={modal.expense?.item} placeholder="e.g. Electricity bill" /></label>
                <div className="form-row">
                  <label>Category<select name="category" defaultValue={modal.expense?.category ?? 'Utilities'}><option>Utilities</option><option>Maintenance</option><option>Services</option></select></label>
                  <label>Amount<input name="amount" type="number" min="1" step="1" required defaultValue={modal.expense?.amount} placeholder="1250" /></label>
                </div>
                <label>Date<input name="date" type="date" required defaultValue={modal.expense?.date ?? localDate()} /></label>
              </>}
              {modal.type === 'payment' && <div className="payment-confirmation">
                <span className="payment-confirm-icon"><Icon name="receipt" size={21} /></span>
                <div><strong>{modal.tenant.name} · {modal.tenant.room}</strong><span>Record a fictional receipt for this preview. No payment will be processed; a linked renter can see the sample receipt.</span></div>
              </div>}
              {modal.type === 'room-status' && <>
                <div className="payment-confirmation">
                  <span className="payment-confirm-icon"><Icon name="door" size={21} /></span>
                  <div><strong>{modal.room.name} · Room {modal.room.room_number}</strong><span>{modal.room.type} · {modal.room.bed_count} beds · {formatPeso(modal.room.rent)}/month</span></div>
                </div>
                <label>Room status<select name="status" defaultValue={modal.room.status}><option>Occupied</option><option>Vacant</option><option>Reserved</option></select></label>
                <label>Tenant when occupied<select name="tenant" defaultValue={modal.room.tenant ?? ''}><option value="">No tenant selected</option>{tenants.map((tenant) => <option key={tenant.name} value={tenant.name}>{tenant.name}</option>)}</select></label>
                <fieldset className="amenity-fieldset">
                  <legend>Room amenities <span>optional</span></legend>
                  <div className="amenity-checkbox-grid">
                    {roomAmenityOptions.map((amenity) => <label className="amenity-checkbox" key={amenity}><input type="checkbox" name="roomAmenities" value={amenity} defaultChecked={modal.room.amenities.includes(amenity)} /><span>{amenity}</span></label>)}
                  </div>
                </fieldset>
                <p className="form-hint">Changes affect fictional preview data only and clear when you leave.</p>
              </>}
              {modalError && <p className="form-error" role="alert">{modalError}</p>}
              <div className="modal-actions">
                {modal.type === 'expense' && modal.expense && <button className="button button-danger" type="button" onClick={() => deleteExpense(modal.expense!)}>Delete expense</button>}
                <button className="button button-secondary" type="button" onClick={closeModal}>Cancel</button>
                <button className="button button-primary" type="submit">
                  {modal.type === 'property' ? 'Add property' : modal.type === 'payment' ? 'Update sample status' : modal.type === 'expense' && modal.expense ? 'Save changes' : 'Save to preview'}
                </button>
              </div>
            </form>
          </section>
        </div>}
        {appMode === 'owner' && previewPlan === 'premium' && <div className="assistant-widget">
          {assistantOpen && <section className="assistant-panel" aria-label="Boardly assistant">
            <div className="assistant-header">
              <span className="assistant-avatar"><Icon name="sparkles" size={18} /></span>
              <div className="assistant-title"><strong>Boardly assistant</strong></div>
              <button className="assistant-close" type="button" aria-label="Close assistant" onClick={() => setAssistantOpen(false)}><Icon name="close" size={17} /></button>
            </div>
            <div className="assistant-messages" aria-live="polite">
              <div className="assistant-day-divider"><span>Today · Boardly Residence</span></div>
              {assistantMessages.map((message) => (
                <div className={`assistant-message ${message.role}`} key={message.id}>
                  {message.role === 'assistant'
                    ? <span className="assistant-message-icon"><Icon name="sparkles" size={14} /></span>
                    : <span className="assistant-user-avatar">JD</span>}
                  <div className="assistant-message-content">
                    <span className="assistant-speaker">{message.role === 'assistant' ? 'Boardly' : 'You'}</span>
                    <p>{message.text}</p>
                  </div>
                </div>
              ))}
              {assistantMessages.length === 1 && <div className="assistant-suggestions">
                <span>TRY ASKING</span>
                <button type="button" onClick={() => askAssistant('Which rooms are vacant?')}><Icon name="door" size={15} /><span>Which rooms are available?</span><b>→</b></button>
                <button type="button" onClick={() => askAssistant('Who has overdue rent?')}><Icon name="receipt" size={15} /><span>Who still owes rent?</span><b>→</b></button>
                <button type="button" onClick={() => askAssistant('Summarize my expenses')}><Icon name="chart" size={15} /><span>How are my expenses?</span><b>→</b></button>
              </div>}
            </div>
            <form className="assistant-input" onSubmit={(event) => { event.preventDefault(); askAssistant(assistantDraft) }}>
              <input aria-label="Message Boardly assistant" placeholder="Message Boardly..." value={assistantDraft} onChange={(event) => setAssistantDraft(event.target.value)} />
              <button type="submit" aria-label="Send message" disabled={!assistantDraft.trim()}><Icon name="send" size={16} /></button>
            </form>
          </section>}
          <button className={`assistant-launcher${assistantOpen ? ' is-open' : ''}`} type="button" aria-label={assistantOpen ? 'Close Boardly assistant' : 'Chat with Boardly'} aria-expanded={assistantOpen} onClick={() => setAssistantOpen((open) => !open)}>
            <img src="/chatbot-mascot-green.svg" alt="" />
          </button>
        </div>}
      </main>
    </div>
    </div>
    {demoPaymentDialog && createPortal(
      <div className="demo-payment-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setDemoPaymentDialog(null) }}>
        <section className="demo-payment-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-payment-title" aria-describedby="demo-payment-description" tabIndex={-1} autoFocus>
          <button className="demo-payment-close" type="button" aria-label="Close payment dialog" onClick={() => setDemoPaymentDialog(null)}>×</button>
          {demoPaymentDialog.receipt ? <>
            <div className="demo-receipt-success"><span><Icon name="check" size={20} /></span><div><span className="demo-receipt-label">SYNTHETIC DEMO RECEIPT</span><h2 id="demo-payment-title">Receipt created</h2></div></div>
            <div className="demo-receipt-paper" aria-live="polite">
              <div className="demo-receipt-number"><span>Receipt number</span><strong>{demoPaymentDialog.receipt.receiptNumber}</strong></div>
              <dl>
                <div><dt>Renter</dt><dd>{demoPaymentDialog.receipt.renterName}</dd></div>
                <div><dt>Property</dt><dd>{demoPaymentDialog.receipt.propertyName}</dd></div>
                <div><dt>Room</dt><dd>{demoPaymentDialog.receipt.roomName}</dd></div>
                <div><dt>Rent period</dt><dd>{demoPaymentDialog.receipt.period}</dd></div>
                <div><dt>Payment method</dt><dd>{demoPaymentDialog.receipt.method} · Simulated</dd></div>
                <div><dt>Date</dt><dd>{demoPaymentDialog.receipt.paidAt}</dd></div>
                <div className="demo-receipt-total"><dt>Amount</dt><dd>{formatPeso(demoPaymentDialog.receipt.amount)}</dd></div>
              </dl>
              <p>This receipt is fictional. No money was transferred, and the owner has not confirmed receiving payment.</p>
            </div>
            <button className="button button-primary demo-payment-submit" type="button" onClick={() => setDemoPaymentDialog(null)}>Done</button>
          </> : <>
            <span className="demo-receipt-label">DEMO PAYMENT</span>
            <h2 id="demo-payment-title">Choose payment method</h2>
            <p id="demo-payment-description" className="demo-payment-summary">{demoPaymentDialog.request.propertyName} · {demoPaymentDialog.request.roomName}<strong>{formatPeso(demoPaymentDialog.request.monthlyRent)}</strong></p>
            <div className="demo-payment-methods" role="group" aria-label="Choose a simulated payment method">
              {(['Cash', 'GCash'] as const).map((method) => <button className={`demo-payment-method${demoPaymentMethod === method ? ' selected' : ''}`} type="button" key={method} aria-pressed={demoPaymentMethod === method} onClick={() => setDemoPaymentMethod(method)}>
                <span className={`demo-payment-method-icon ${method === 'GCash' ? 'gcash' : 'cash'}`}><Icon name={method === 'Cash' ? 'wallet' : 'receipt'} size={19} /></span>
                <span><strong>{method}</strong><small>{method === 'Cash' ? 'Simulated cash payment' : 'Simulated GCash payment'}</small></span>
                <i aria-hidden="true" />
              </button>)}
            </div>
            <p className="demo-payment-dialog-note">Preview only. This does not open GCash, charge an account, or notify the owner that money was received.</p>
            <button className="button button-primary demo-payment-submit" type="button" onClick={confirmDemoPayment}>Confirm demo payment</button>
          </>}
        </section>
      </div>,
      document.body,
    )}
    {focusedRoom && createPortal(
      <div className="room-focus-layer">
        <button className={`room-focus-backdrop${roomViewClosing ? ' is-closing' : ''}`} type="button" aria-label="Close room details" onClick={closeRoomFocus} />
        <article className={`room-card is-expanded${focusedRoomEditing ? ' is-editing' : ''}${roomViewClosing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-label={`${focusedRoom.name} details`} onKeyDown={(event) => { if (event.key === 'Escape') closeRoomFocus() }}>
          <div className={`room-focus-layout${focusedRoomEditing && modal?.type === 'room-status' ? ' is-editing' : ''}`}>
            {focusedRoomEditing && modal?.type === 'room-status' && <section className="room-focus-edit-panel" aria-label="Edit room details">
              <div className="room-focus-edit-heading"><div><span className="detail-eyebrow">ROOM SETTINGS</span><h2>Edit room</h2></div><button className="room-focus-back-button" type="button" onClick={closeModal}>Cancel</button></div>
              <form className="room-focus-edit-form" onSubmit={submitModal}>
                <label>Room status<select name="status" defaultValue={focusedRoom.status}><option>Occupied</option><option>Vacant</option><option>Reserved</option></select></label>
                <label>Tenant when occupied<select name="tenant" defaultValue={focusedRoom.tenant ?? ''}><option value="">No tenant selected</option>{tenants.map((tenant) => <option key={tenant.name} value={tenant.name}>{tenant.name}</option>)}</select></label>
                <fieldset className="amenity-fieldset"><legend>Room amenities <span>optional</span></legend><div className="amenity-checkbox-grid">{roomAmenityOptions.map((amenity) => <label className="amenity-checkbox" key={amenity}><input type="checkbox" name="roomAmenities" value={amenity} defaultChecked={focusedRoom.amenities.includes(amenity)} /><span>{amenity}</span></label>)}</div></fieldset>
                <p className="form-hint">Changes affect fictional preview data only and clear when you leave.</p>
                {modalError && <p className="form-error" role="alert">{modalError}</p>}
                <div className="room-focus-edit-actions"><button className="button button-secondary" type="button" onClick={closeModal}>Cancel</button><button className="button button-primary" type="submit">Save changes</button></div>
              </form>
            </section>}
            <div className="room-focus-preview">
              <div className={`room-card-illustration room-illustration-${focusedRoom.status.toLowerCase()}${focusedRoom.imageUrl ? ' has-room-photo' : ''}`}>
                {focusedRoom.imageUrl && <img className="room-card-photo" src={focusedRoom.imageUrl} alt={`${focusedRoom.name} room`} onError={(event) => { const cover = event.currentTarget.parentElement; cover?.classList.remove('has-room-photo'); event.currentTarget.remove() }} />}
                <span className="room-card-door"><Icon name="door" size={27} /></span>
                <span className={`status-pill room-status ${focusedRoom.status.toLowerCase()}`}><i />{focusedRoom.status}</span>
              </div>
              <div className="room-card-content room-card-content-revealed">
                <div className="room-focus-heading"><div className="room-card-title"><div><h3>{focusedRoom.name}</h3><span>Room {focusedRoom.room_number} · {focusedRoom.type}</span></div><button className="icon-button row-more" aria-label={`Options for ${focusedRoom.name}`} type="button" onClick={() => { openModal({ type: 'room-status', room: focusedRoom }); setFocusedRoomEditing(true) }}><Icon name="dots" /></button></div><button className="room-focus-back-button" type="button" autoFocus={!focusedRoomEditing} onClick={closeRoomFocus}>← Back to rooms</button></div>
                <div className="room-card-footer"><span>{focusedRoom.bed_count} bed{focusedRoom.bed_count === 1 ? '' : 's'} · {focusedRoom.tenant ?? 'Available to rent'}</span><strong>{formatPeso(focusedRoom.rent)}<small>/mo</small></strong></div>
                {focusedRoom.amenities.length > 0 && <div className="room-card-amenities" aria-label="Room amenities">{focusedRoom.amenities.map((amenity) => <span key={amenity}>{amenity}</span>)}</div>}
                {!focusedRoomEditing && <button className="room-edit-button" type="button" onClick={() => { openModal({ type: 'room-status', room: focusedRoom }); setFocusedRoomEditing(true) }}>Edit room &amp; amenities</button>}
              </div>
            </div>
          </div>
        </article>
      </div>, document.body,
    )}
    {focusedRenterRoom && createPortal(
      <div className="room-focus-layer renter-room-focus-layer">
        <button className="room-focus-backdrop" type="button" aria-label="Close room details" onClick={() => setFocusedRenterRoom(null)} />
        <article className="room-card is-expanded renter-room-focus" role="dialog" aria-modal="true" aria-label={`${focusedRenterRoom.room.name} details`} onKeyDown={(event) => { if (event.key === 'Escape') setFocusedRenterRoom(null) }}>
          <button className="renter-room-focus-close" type="button" autoFocus aria-label="Close room details" onClick={() => setFocusedRenterRoom(null)}><Icon name="close" size={18} /></button>
          <div className="renter-room-focus-photo">
            {focusedRenterRoom.room.imageUrl ? <img src={focusedRenterRoom.room.imageUrl} alt={`${focusedRenterRoom.room.name} room`} onError={(event) => { event.currentTarget.remove() }} /> : <Icon name="door" size={38} />}
            <span className="status-pill status-accepted">Available</span>
          </div>
          <div className="renter-room-focus-content">
            <span className="detail-eyebrow">ROOM DETAILS</span>
            <h2>{focusedRenterRoom.room.roomNumber ? `Room ${focusedRenterRoom.room.roomNumber}` : focusedRenterRoom.room.name}</h2>
            <p className="renter-room-focus-property">{focusedRenterRoom.propertyName}</p>
            <div className="renter-room-focus-summary"><TypingText text={`Room details for ${focusedRenterRoom.propertyName}. Review the room type, bathroom access, and amenities before requesting a stay.`} startDelay={80} /></div>
            <dl className="renter-room-focus-facts">
              <div><dt>Room type</dt><dd><TypingText text={focusedRenterRoom.room.bedCount ? (focusedRenterRoom.room.bedCount === 1 ? 'Single occupancy' : `${focusedRenterRoom.room.bedCount}-bed shared room`) : focusedRenterRoom.room.roomType === 'shared' ? 'Shared room' : 'Private room'} startDelay={250} /></dd></div>
              <div><dt>Bathroom</dt><dd><TypingText text={focusedRenterRoom.room.bathroomAccess ? `${focusedRenterRoom.room.bathroomAccess === 'private' ? 'Private' : 'Shared'} bathroom` : 'Not specified'} startDelay={420} /></dd></div>
              <div><dt>Room style</dt><dd><TypingText text={focusedRenterRoom.room.roomStyle === 'studio' ? 'Studio' : 'Standard'} startDelay={590} /></dd></div>
              <div><dt>Amenities</dt><dd><TypingText text={focusedRenterRoom.room.amenities.length ? focusedRenterRoom.room.amenities.join(', ') : 'No room amenities listed'} startDelay={760} /></dd></div>
            </dl>
            <div className="renter-room-focus-footer"><strong>₱{focusedRenterRoom.room.rent.toLocaleString('en-PH')}<small>/month</small></strong><button className="button button-primary" type="button" onClick={() => { setFocusedRenterRoom(null); window.setTimeout(() => document.querySelector('.stay-request-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60) }}>Continue with this room</button></div>
          </div>
        </article>
      </div>, document.body,
    )}
    </>
  )
}

export default App
