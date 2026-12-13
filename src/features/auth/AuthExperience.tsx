import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react'
import boardlyLogo from '../../assets/boardly-logo.png'
import '../../styles/AuthExperience.css'
import { confirmPasswordReset, establishSession, formatUserError, getFrontendMode, requestPasswordReset, restoreSession } from './api'
import type { AuthResponse } from './api'
import type { OwnerPlanCode } from '../plans/planAccess'
import LandingExperience from './LandingExperience'

const PILOT_INVITATION_MESSAGE = 'Owner registration is invitation-only during the pilot. Contact the Boardly team for an invitation.'

type Props = {
  onEnterRenter: (nickname: string) => void
  onPreviewOwner: (plan?: OwnerPlanCode) => void
  onOwnerAuthenticated: (session: AuthResponse) => void
  onRenterAuthenticated: (session: AuthResponse) => void
}

type Screen = 'landing' | 'login' | 'register' | 'owner-register' | 'owner-demo-verification' | 'owner-plan-select' | 'forgot' | 'reset' | 'pending' | 'owner-access'
type SignupRole = 'renter' | 'owner'
type OwnerStep = 1 | 2 | 3 | 4
type OwnerAccount = {
  fullName: string
  nickname: string
  email: string
  phone: string
}
type PropertyDetails = {
  name: string
  address: string
  city: string
  province: string
  roomCount: string
  propertyType: string
  rentRange: string
  description: string
}
type UploadedDocument = {
  name: string
  size: number
  file: File
}
type DocumentKind = 'governmentId' | 'ownershipProof' | 'permit'
type PaidPlan = 'PRO' | 'PREMIUM'

const documentLimit = 10 * 1024 * 1024
const demoOwnerAccount = {
  fullName: 'Alex Sample',
  nickname: 'Alex',
  email: 'owner.demo@example.invalid',
  phone: '09000000000',
  password: 'BoardlyDemo123',
}
const demoOwnerProperty: PropertyDetails = {
  name: 'Sample Boarding House',
  address: '123 Demo Street',
  city: 'Quezon City',
  province: 'Metro Manila',
  roomCount: '6–10',
  propertyType: 'Boarding House',
  rentRange: '₱5,000–₱8,000',
  description: 'A fictional boarding house used to preview the owner signup steps.',
}
const acceptedExtensions = ['jpg', 'jpeg', 'png', 'pdf']
const extensionMimeTypes: Record<string, string[]> = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  pdf: ['application/pdf'],
}
const featureItems = [
  { number: '01', title: 'Room management', description: 'Keep room details, rates, and availability organized in one clear view.' },
  { number: '02', title: 'Tenant management', description: 'Keep track of tenant details, room assignments, and move-ins.' },
  { number: '03', title: 'Payment tracking', description: 'See what rent is paid, due soon, or still outstanding.' },
  { number: '04', title: 'Expense tracking', description: 'Record property costs and understand where your money goes.' },
  { number: '05', title: 'Profit monitoring', description: 'Review income, expenses, occupancy, and estimated profit.' },
  { number: '06', title: 'Vacancy management', description: 'Make available rooms easier to discover by room seekers.' },
  { number: '07', title: 'AI business assistant', description: 'A future assistant can help owners make sense of their property data.' },
]
const walkthroughSteps = [
  { title: 'Create your owner account', description: 'Start with a secure owner account and a few basic details.', screen: 'account', eyebrow: 'OWNER ACCOUNT', metric: 'Set up your account', sample: { fields: ['Full name', 'Email address', 'Password'], action: 'Continue' } },
  { title: 'Register your boarding house', description: 'Add your property details so rooms, tenants, and rent stay together.', screen: 'property', eyebrow: 'PROPERTY PROFILE', metric: 'Sample property · 12 rooms', sample: { property: 'Sample Boarding House', type: 'Boarding house · Sample property', rooms: 12, available: 3 } },
  { title: 'Add rooms and tenants', description: 'Set up room availability and keep each tenant assignment easy to find.', screen: 'rooms', eyebrow: 'ROOMS AT A GLANCE', metric: '9 occupied · 3 available', sample: { rooms: ['occupied', 'occupied', 'vacant', 'occupied', 'repair', 'occupied', 'vacant', 'occupied', 'occupied', 'vacant', 'occupied', 'occupied'] } },
  { title: 'Track rent and expenses', description: 'Record rent and property costs to see what is paid and what needs attention.', screen: 'finance', eyebrow: 'MONTHLY ACTIVITY', metric: '₱48,500 collected', sample: { paid: '₱48,500', due: '₱12,000', expenses: '₱8,200', bars: [34, 52, 43, 73, 62, 88] } },
  { title: 'Monitor performance', description: 'Review occupancy and cash activity in one clear property overview.', screen: 'overview', eyebrow: 'PROPERTY OVERVIEW', metric: '75% occupancy', sample: { occupied: 9, vacant: 3, netCash: '₱40,300', occupancy: '75%' } },
] as const

function WalkthroughScreen({ step }: { step: typeof walkthroughSteps[number] }) {
  if (step.screen === 'account') return <div className="walkthrough-screen-content walkthrough-screen-account-preview" key={step.screen}>
    <img src="/owner-signup-preview.png" alt="Sample of the Create your owner account signup screen" />
  </div>
  if (step.screen === 'property') return <div className="walkthrough-screen-content walkthrough-screen-registration-preview" key={step.screen}>
    <img src="/owner-registration-preview.png" alt="Sample of the owner registration form with account details and setup steps" />
  </div>
  if (step.screen === 'rooms') return <div className="walkthrough-screen-content walkthrough-screen-rooms-preview" key={step.screen}>
    <img src="/landing-step-3-rooms.png" alt="Boardly owner Rooms page showing room cards and their occupancy status" />
  </div>
  if (step.screen === 'finance') return <div className="walkthrough-screen-content walkthrough-screen-finance-preview" key={step.screen}>
    <img src="/landing-step-4-finance.png" alt="Boardly owner Payments page showing rent summaries and tenant payment statuses" />
  </div>
  if (step.screen === 'overview') return <div className="walkthrough-screen-content walkthrough-screen-overview-preview" key={step.screen}>
    <img src="/landing-step-5-overview.png" alt="Boardly owner Financial Overview showing income, rent, expenses, profit, and the expense breakdown chart" />
  </div>
  return null
}

function ProcessWalkthrough() {
  const [activeStep, setActiveStep] = useState(0)
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([])
  useEffect(() => {
    const targets = stepRefs.current.filter((step): step is HTMLButtonElement => Boolean(step))
    if (!('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (visible) setActiveStep(Number((visible.target as HTMLElement).dataset.stepIndex))
    }, { rootMargin: '-42% 0px -42% 0px', threshold: [0, .25, .5, .75, 1] })
    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [])
  const activate = (index: number, scroll = false) => {
    setActiveStep(index)
    if (scroll) stepRefs.current[index]?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  }
  const handleKeys = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + walkthroughSteps.length) % walkthroughSteps.length
    activate(next, true)
    stepRefs.current[next]?.focus()
  }
  const progress = activeStep / (walkthroughSteps.length - 1) * 100
  return <section className="landing-process" id="how-it-works">
    <div className="landing-section-heading"><span>A SIMPLE PLACE TO START</span><h2>From setup to a clearer picture.</h2><p>Set up your property and bring the day-to-day details together.</p></div>
    <div className="walkthrough-layout">
      <div className="walkthrough-steps-wrap">
        <div className="walkthrough-progress-track" aria-hidden="true"><i style={{ height: `${progress}%` }} /></div>
        <div className="walkthrough-steps" aria-label="Boardly setup steps">
          {walkthroughSteps.map((step, index) => <button className={`walkthrough-step${index === activeStep ? ' is-active' : ''}`} type="button" key={step.title} ref={(element) => { stepRefs.current[index] = element }} data-step-index={index} onClick={() => activate(index, true)} onKeyDown={(event) => handleKeys(event, index)} aria-current={index === activeStep ? 'step' : undefined}>
            <span className="walkthrough-step-number">{index < activeStep ? '✓' : String(index + 1).padStart(2, '0')}</span>
            <span className="walkthrough-step-copy"><strong>{step.title}</strong>{index === activeStep && <small>{step.description}</small>}</span>
          </button>)}
        </div>
        <span className="sr-only" aria-live="polite" aria-atomic="true">Step {activeStep + 1}: {walkthroughSteps[activeStep].title}</span>
      </div>
      <div className="walkthrough-device-column" aria-label="Preview of the active Boardly setup step">
        <div className="walkthrough-glow" />
        <div className="walkthrough-laptop"><div className="walkthrough-laptop-lid"><div className="walkthrough-laptop-screen"><WalkthroughScreen key={activeStep} step={walkthroughSteps[activeStep]} /></div></div><div className="walkthrough-laptop-base"><i /></div></div>
        <div className="walkthrough-laptop-caption">A clearer view, one step at a time</div>
      </div>
    </div>
  </section>
}
function FeatureOrbit() {
  const orbitRef = useRef<HTMLDivElement>(null)
  const hoverIndex = useRef(-1)

  useEffect(() => {
    const orbit = orbitRef.current
    if (!orbit) return
    const wide = window.matchMedia('(min-width: 1101px)')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const cards = Array.from(orbit.querySelectorAll<HTMLElement>('.landing-orbit-card'))
    if (!wide.matches || !cards.length) return
    const place = (rotation: number) => {
      const bounds = orbit.getBoundingClientRect()
      const width = Math.min(245, Math.max(200, bounds.width * .18))
      const rx = Math.min(bounds.width * .42, (bounds.width - width) / 2)
      const ry = Math.min(bounds.height * .39, (bounds.height - 190) / 2)
      cards.forEach((card, index) => {
        const angle = rotation + index * Math.PI * 2 / cards.length
        const sine = Math.sin(angle)
        const depth = (sine + 1) / 2
        card.style.left = '50%'; card.style.top = '50%'
        card.style.opacity = String(.42 + depth * .58)
        card.style.filter = `blur(${(1 - depth) * 1.6}px)`
        card.style.zIndex = String(1 + Math.round(depth * 29))
        card.style.transform = `translate3d(${Math.cos(angle) * rx}px, ${sine * ry}px, ${(depth - .5) * 280}px) translate(-50%, -50%) scale(${.72 + depth * .28})`
        card.tabIndex = 0
      })
    }
    const onLeave = (event: PointerEvent) => {
      if (!(event.relatedTarget instanceof Node) || !orbit.contains(event.relatedTarget)) hoverIndex.current = -1
    }
    const removers = cards.map((card, index) => {
      const enter = (event: PointerEvent) => { if (event.pointerType !== 'touch') hoverIndex.current = index }
      const focus = () => { hoverIndex.current = index }
      const blur = () => { if (hoverIndex.current === index) hoverIndex.current = -1 }
      card.addEventListener('pointerenter', enter); card.addEventListener('focus', focus); card.addEventListener('blur', blur)
      return () => { card.removeEventListener('pointerenter', enter); card.removeEventListener('focus', focus); card.removeEventListener('blur', blur) }
    })
    orbit.addEventListener('pointerleave', onLeave)
    let rotation = Math.PI / 2
    let frame = 0
    let last = 0
    let visible = true
    const animate = (now: number) => {
      if (!visible || reduced.matches) { frame = 0; return }
      const delta = last ? Math.min((now - last) / 1000, .05) : 0
      last = now
      if (hoverIndex.current >= 0) {
        const front = Math.PI / 2 - hoverIndex.current * Math.PI * 2 / cards.length
        rotation += Math.atan2(Math.sin(front - rotation), Math.cos(front - rotation)) * Math.min(delta * 3.2, 1)
      } else rotation += delta * Math.PI * 2 / 34
      place(rotation); frame = requestAnimationFrame(animate)
    }
    const start = () => { if (!frame && visible && !reduced.matches) frame = requestAnimationFrame(animate) }
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting); last = 0
      if (visible) start(); else if (frame) { cancelAnimationFrame(frame); frame = 0 }
    }, { threshold: .08 }) : null
    observer?.observe(orbit)
    if (!observer) start()
    const onMotionChange = () => {
      if (reduced.matches) { if (frame) cancelAnimationFrame(frame); frame = 0; hoverIndex.current = -1; place(Math.PI / 2) }
      else start()
    }
    reduced.addEventListener('change', onMotionChange)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      observer?.disconnect(); reduced.removeEventListener('change', onMotionChange)
      orbit.removeEventListener('pointerleave', onLeave); removers.forEach((remove) => remove())
    }
  }, [])

  return <div className="landing-feature-orbit" ref={orbitRef}>
    <div className="landing-section-heading landing-feature-center">
      <span>LESS GUESSWORK, MORE CLARITY</span>
      <h2>Everything your property needs, <em>all in one place.</em></h2>
      <p>Spend less time juggling lists and more time taking care of the people who call your property home.</p>
    </div>
    {featureItems.map((feature, index) => <article className={`landing-feature-card landing-orbit-card landing-orbit-card-${index + 1} tilt-card`} key={feature.number}>
      <span>{feature.number}</span><h3>{feature.title}</h3><p>{feature.description}</p><i>↗</i>
    </article>)}
  </div>
}

const pricingPlans = [
  {
    name: 'FREE',
    price: '₱0',
    description: 'Starter plan • Try Boardly',
    features: [
      '1 property',
      'Up to 5 rooms',
      'Basic tenant records',
      'Room occupancy status',
      'Basic rent payment recording',
      'Basic dashboard',
      'No advanced financial reports',
      'No expense analytics',
    ],
    action: 'Get Started Free',
  },
  {
    name: 'PRO',
    price: '₱99',
    description: 'Growth plan • Manage efficiently',
    features: [
      '1 property',
      'Up to 20 rooms',
      'Full tenant management',
      'Complete rent payment history',
      'Expense tracking',
      'Overdue payment monitoring',
      'Monthly income and expense reports',
      'Payment reminders',
      'Downloadable reports',
    ],
    action: 'Choose Pro',
  },
  {
    name: 'PREMIUM',
    price: '₱199',
    description: 'Business plan • Advanced insights',
    features: [
      'Multiple properties',
      'Unlimited rooms (fair-use policy)',
      'Everything in Pro',
      'Advanced financial dashboard',
      'Profit and performance analysis',
      'Vacancy insights',
      'AI business assistant',
      'AI listing generator',
      'Advanced reports',
      'Priority customer support',
    ],
    action: 'Choose Premium',
  },
] as const

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
}

function isValidPassword(password: string) {
  return password.length >= 12 && password.length <= 128
}

function isValidPhilippinePhone(phone: string) {
  const compact = phone.replace(/[\s()-]/g, '')
  return /^(?:09\d{9}|\+639\d{9}|639\d{9})$/.test(compact)
}

function formatFileSize(size: number) {
  return size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`
}

function AuthExperience({ onEnterRenter, onPreviewOwner, onOwnerAuthenticated, onRenterAuthenticated }: Props) {
  const connected = getFrontendMode().kind === 'connected'
  const [screen, setScreen] = useState<Screen>(() => new URLSearchParams(window.location.hash.slice(1)).has('reset_token') ? 'reset' : 'landing')
  const [signupChoiceOpen, setSignupChoiceOpen] = useState(false)
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reset_token') ?? '')
  const [signupRole, setSignupRole] = useState<SignupRole>('renter')
  const [demoSignupPlan, setDemoSignupPlan] = useState<OwnerPlanCode>('free')
  const [ownerStep, setOwnerStep] = useState<OwnerStep>(1)
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formMessage, setFormMessage] = useState('')
  const [ownerAccount, setOwnerAccount] = useState<OwnerAccount>({ fullName: '', nickname: '', email: '', phone: '' })
  const [property, setProperty] = useState<PropertyDetails>({
    name: '',
    address: '',
    city: '',
    province: '',
    roomCount: '',
    propertyType: '',
    rentRange: '',
    description: '',
  })
  const [documents, setDocuments] = useState<Record<DocumentKind, UploadedDocument | null>>({
    governmentId: null,
    ownershipProof: null,
    permit: null,
  })
  const [confirmedAccurate, setConfirmedAccurate] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState<PaidPlan | null>(null)
  const [sessionRestored, setSessionRestored] = useState(!connected)
  const sessionRestorePromise = useRef<ReturnType<typeof restoreSession> | null>(null)
  const signupChoiceDialogRef = useRef<HTMLElement | null>(null)
  const signupChoiceTriggerRef = useRef<HTMLElement | null>(null)
  const fileInputs = useRef<Record<DocumentKind, HTMLInputElement | null>>({
    governmentId: null,
    ownershipProof: null,
    permit: null,
  })

  useEffect(() => {
    if (!new URLSearchParams(window.location.hash.slice(1)).has('reset_token')) return
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  useEffect(() => {
    if (!selectedPlan) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedPlan(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedPlan])

  useEffect(() => {
    if (!signupChoiceOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusFrame = window.requestAnimationFrame(() => {
      signupChoiceDialogRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus()
    })
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSignupChoiceOpen(false)
        return
      }
      if (event.key !== 'Tab' || !signupChoiceDialogRef.current) return
      const buttons = Array.from(signupChoiceDialogRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      if (signupChoiceTriggerRef.current?.isConnected) signupChoiceTriggerRef.current.focus()
      signupChoiceTriggerRef.current = null
    }
  }, [signupChoiceOpen])

  useEffect(() => {
    if (!connected) return
    let mounted = true
    sessionRestorePromise.current ??= restoreSession()
    void sessionRestorePromise.current
      .then((session) => {
        if (mounted) {
          if (session.platform_role === 'renter') onRenterAuthenticated(session)
          else onOwnerAuthenticated(session)
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setSessionRestored(true)
      })
    return () => { mounted = false }
  }, [connected, onOwnerAuthenticated, onRenterAuthenticated])

  const resetMessages = () => {
    setFieldErrors({})
    setFormMessage('')
  }

  const startRegistration = () => {
    resetMessages()
    signupChoiceTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSignupChoiceOpen(true)
  }

  const startSignupForRole = (role: SignupRole) => {
    setSignupChoiceOpen(false)
    if (connected) {
      setSignupRole(role)
      setScreen('register')
      return
    }
    resetMessages()
    setSignupRole(role)
    setOwnerStep(1)
    setOwnerAccount({ fullName: '', nickname: '', email: '', phone: '' })
    setProperty({
      name: '',
      address: '',
      city: '',
      province: '',
      roomCount: '',
      propertyType: '',
      rentRange: '',
      description: '',
    })
    setDocuments({ governmentId: null, ownershipProof: null, permit: null })
    setConfirmedAccurate(false)
    setScreen('register')
  }

  const startOwnerRegistration = () => {
    if (connected) {
      setSignupChoiceOpen(false)
      resetMessages()
      setScreen('owner-access')
      return
    }
    resetMessages()
    setDemoSignupPlan('free')
    startSignupForRole('owner')
  }

  const startPaidPlanSignup = (plan: PaidPlan) => {
    setDemoSignupPlan(plan.toLowerCase() as OwnerPlanCode)
    setSelectedPlan(null)
    startSignupForRole('owner')
  }

  const openLogin = () => {
    setSignupChoiceOpen(false)
    resetMessages()
    setShowPassword(false)
    setScreen('login')
  }

  const validatePassword = (values: FormData, errors: Record<string, string>) => {
    const password = String(values.get('password') ?? '')
    const confirmation = String(values.get('confirmPassword') ?? '')
    if (!isValidPassword(password)) {
      errors.password = 'Use a password between 12 and 128 characters.'
    }
    if (!confirmation || confirmation !== password) {
      errors.confirmPassword = 'Confirm password must match the password.'
    }
  }

  const submitRenterRegistration = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const nickname = String(values.get('nickname') ?? '').trim().replace(/\s+/g, ' ')
    const email = String(values.get('email') ?? '').trim()
    const errors: Record<string, string> = {}
    if (nickname.length < 2 || nickname.length > 30) errors.nickname = 'Enter a nickname between 2 and 30 characters.'
    if (!isValidEmail(email)) errors.email = 'Enter a valid email address.'
    validatePassword(values, errors)
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    if (!connected) {
      onEnterRenter('')
      return
    }
    void establishSession('/api/v1/auth/renter/register', email, String(values.get('password') ?? ''))
      .then(onRenterAuthenticated)
      .catch((error) => setFormMessage(formatUserError(error, 'Unable to create your renter account. Please try again.')))
  }

  const continueOwnerAccount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const account = {
      fullName: String(values.get('fullName') ?? '').trim().replace(/\s+/g, ' '),
      nickname: String(values.get('nickname') ?? '').trim().replace(/\s+/g, ' '),
      email: String(values.get('email') ?? '').trim(),
      phone: String(values.get('phone') ?? '').trim(),
    }
    const errors: Record<string, string> = {}
    if (Array.from(account.fullName.matchAll(/\p{L}/gu)).length < 3 || !/^[\p{L}][\p{L}\s.'-]{1,78}[\p{L}]$/u.test(account.fullName)) {
      errors.fullName = 'Enter your full name using at least 3 letters.'
    }
    if (account.nickname.length < 2 || account.nickname.length > 30) errors.nickname = 'Enter a nickname between 2 and 30 characters.'
    if (!isValidEmail(account.email)) errors.email = 'Enter a valid email address.'
    if (!isValidPhilippinePhone(account.phone)) errors.phone = 'Enter a Philippine mobile number, such as 09XXXXXXXXX or +639XXXXXXXXX.'
    validatePassword(values, errors)
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setOwnerAccount(account)
    setOwnerStep(2)
    resetMessages()
  }

  const continuePropertyDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const details: PropertyDetails = {
      name: String(values.get('propertyName') ?? '').trim(),
      address: String(values.get('address') ?? '').trim(),
      city: String(values.get('city') ?? '').trim(),
      province: String(values.get('province') ?? '').trim(),
      roomCount: String(values.get('roomCount') ?? ''),
      propertyType: String(values.get('propertyType') ?? ''),
      rentRange: String(values.get('rentRange') ?? ''),
      description: String(values.get('description') ?? '').trim(),
    }
    const errors: Record<string, string> = {}
    if (details.name.length < 3) errors.propertyName = 'Enter a boarding-house name with at least 3 characters.'
    if (details.address.length < 8) errors.address = 'Enter a complete street or property address.'
    if (details.city.length < 2) errors.city = 'Enter the city or municipality.'
    if (details.province.length < 2) errors.province = 'Enter the province or region.'
    if (!details.roomCount) errors.roomCount = 'Choose the closest room-count range.'
    if (!details.propertyType) errors.propertyType = 'Choose a property type.'
    if (!details.rentRange) errors.rentRange = 'Choose an estimated monthly rent range.'
    if (details.description.length < 25) errors.description = 'Add a short description of at least 25 characters.'
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setProperty(details)
    setOwnerStep(3)
    resetMessages()
  }

  const handleDocument = (kind: DocumentKind, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!acceptedExtensions.includes(extension)
      || Boolean(file.type) && !extensionMimeTypes[extension]?.includes(file.type)) {
      setFieldErrors((current) => ({ ...current, [kind]: 'Choose a JPG, JPEG, PNG, or PDF file.' }))
      event.target.value = ''
      return
    }
    if (file.size > documentLimit) {
      setFieldErrors((current) => ({ ...current, [kind]: 'File is larger than the 10 MB limit. Choose a smaller document.' }))
      event.target.value = ''
      return
    }
    setDocuments((current) => ({ ...current, [kind]: { name: file.name, size: file.size, file } }))
    setFieldErrors((current) => {
      const next = { ...current }
      delete next[kind]
      return next
    })
    setFormMessage('')
  }

  const attachFictionalDocument = (kind: DocumentKind) => {
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 600
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#f4f8fb'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = '#9eb3c3'
    context.lineWidth = 4
    context.strokeRect(24, 24, canvas.width - 48, canvas.height - 48)
    context.textAlign = 'center'
    context.fillStyle = '#24506a'
    context.font = 'bold 48px sans-serif'
    context.fillText('SAMPLE ONLY', canvas.width / 2, 210)
    context.font = 'bold 30px sans-serif'
    context.fillText(kind === 'governmentId' ? 'DEMO ID UPLOAD' : kind === 'ownershipProof' ? 'DEMO OWNERSHIP FILE' : 'DEMO PERMIT FILE', canvas.width / 2, 280)
    context.fillStyle = '#536979'
    context.font = '24px sans-serif'
    context.fillText('NOT A REAL ID, PERMIT, OR PROOF OF OWNERSHIP', canvas.width / 2, 350)
    context.fillText('For interface testing only · Not uploaded or stored', canvas.width / 2, 405)
    canvas.toBlob((blob) => {
      if (!blob) return
      const file = new File([blob], `SAMPLE-NOT-REAL-${kind}.png`, { type: 'image/png' })
      setDocuments((current) => ({ ...current, [kind]: { name: file.name, size: file.size, file } }))
      setFieldErrors((current) => {
        const next = { ...current }
        delete next[kind]
        return next
      })
      setFormMessage('')
    }, 'image/png')
  }

  const goToReview = () => {
    const errors: Record<string, string> = {}
    if (!documents.governmentId) errors.governmentId = 'Please upload a valid government-issued ID.'
    if (!documents.ownershipProof) errors.ownershipProof = 'Please upload proof of ownership or authorization.'
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setOwnerStep(4)
    resetMessages()
  }

  const submitOwnerApplication = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!confirmedAccurate) {
      setFieldErrors({ confirmation: 'Confirm that the information you provided is accurate before submitting.' })
      return
    }
    setFieldErrors({})
    setFormMessage('')
    setScreen('owner-plan-select')
  }

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const email = String(values.get('email') ?? '').trim()
    const password = String(values.get('password') ?? '')
    const errors: Record<string, string> = {}
    if (!isValidEmail(email)) errors.email = 'Enter a valid email address.'
    if (!password) errors.password = 'Enter a password to continue.'
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setFormMessage('')
    if (!connected) {
      onEnterRenter('')
      return
    }
    try {
      const result = await establishSession('/api/v1/auth/login', email, password)
      if (result.platform_role === 'renter') onRenterAuthenticated(result)
      else onOwnerAuthenticated(result)
    } catch (error) {
      setFormMessage(formatUserError(error, 'Unable to sign in. Please check your connection and try again.'))
    }
  }

  const submitPasswordResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const email = String(values.get('email') ?? '').trim()
    if (!isValidEmail(email)) {
      setFieldErrors({ email: 'Enter a valid email address.' })
      return
    }
    setFieldErrors({})
    setFormMessage('')
    try {
      const result = await requestPasswordReset(email)
      setFormMessage(result.message)
    } catch (error) {
      setFormMessage(formatUserError(error, 'Unable to request a password reset. Please try again.'))
    }
  }

  const submitPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const errors: Record<string, string> = {}
    validatePassword(values, errors)
    setFieldErrors(errors)
    if (!resetToken) {
      setFormMessage('This password reset link is missing or invalid. Request a new link to continue.')
      return
    }
    if (Object.keys(errors).length) return
    setFormMessage('')
    try {
      await confirmPasswordReset(resetToken, String(values.get('password') ?? ''))
      setResetToken('')
      setScreen('login')
      setFormMessage('Your password was updated. Sign in with your new password.')
    } catch (error) {
      setFormMessage(formatUserError(error, 'This password reset link is invalid or expired. Request a new link to continue.'))
    }
  }

  const submitOwnerRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (connected) {
      setFormMessage(PILOT_INVITATION_MESSAGE)
      return
    }
    const values = new FormData(event.currentTarget)
    const email = String(values.get('email') ?? '').trim()
    const password = String(values.get('password') ?? '')
    const confirmation = String(values.get('confirmPassword') ?? '')
    const errors: Record<string, string> = {}
    if (!isValidEmail(email)) errors.email = 'Enter a valid email address.'
    if (!isValidPassword(password)) errors.password = 'Use a password between 12 and 128 characters.'
    if (password !== confirmation) errors.confirmPassword = 'Confirm password must match the password.'
    setFieldErrors(errors)
    if (Object.keys(errors).length) return
    setScreen('owner-demo-verification')
    return
  }

  const renderError = (field: string) => fieldErrors[field]
    ? <span className="auth-field-error" role="alert">{fieldErrors[field]}</span>
    : null

  const passwordFields = (confirmPassword = true, demoSample = false) => <>
    <label className="auth-label">Password
      <span className="auth-password-wrap">
        <input name="password" type={showPassword ? 'text' : 'password'} autoComplete={screen === 'login' ? 'current-password' : 'new-password'} required defaultValue={demoSample ? demoOwnerAccount.password : undefined} />
        <button className="auth-show-password" type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
      </span>
      {renderError('password')}
      {screen !== 'login' && <small>Use 12 to 128 characters. No special character pattern is required.</small>}
    </label>
    {confirmPassword && <label className="auth-label">Confirm password
      <input name="confirmPassword" type="password" autoComplete="new-password" required defaultValue={demoSample ? demoOwnerAccount.password : undefined} />
      {renderError('confirmPassword')}
    </label>}
  </>

  const documentUpload = (kind: DocumentKind, title: string, required: boolean) => {
    const uploaded = documents[kind]
    return <div className="document-upload" key={kind}>
      <div className="document-upload-heading"><span><strong>{title}</strong>{required && <em>Required</em>}{!required && <em>Optional</em>}</span>
        {uploaded && <span className="document-pending">Local preview</span>}
      </div>
      <p>JPG, JPEG, PNG, or PDF · Maximum file size 10 MB</p>
      <input
        ref={(element) => { fileInputs.current[kind] = element }}
        type="file"
        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
        onChange={(event) => handleDocument(kind, event)}
        aria-label={`Upload ${title}`}
      />
      {uploaded ? <div className="uploaded-document">
        <span className="document-file-mark">{uploaded.name.split('.').pop()?.toUpperCase()}</span>
        <span className="uploaded-document-info"><strong>{uploaded.name}</strong><small>{formatFileSize(uploaded.size)} · Stored in this page only</small></span>
        <button type="button" onClick={() => fileInputs.current[kind]?.click()}>Replace</button>
        <button type="button" aria-label={`Remove ${title}`} onClick={() => {
          setDocuments((current) => ({ ...current, [kind]: null }))
          if (fileInputs.current[kind]) fileInputs.current[kind]!.value = ''
        }}>Remove</button>
      </div> : <button className="document-choose-button" type="button" onClick={() => fileInputs.current[kind]?.click()}><span aria-hidden="true">↑</span> Upload document</button>}
      {!connected && <button className="auth-secondary-button" type="button" onClick={() => attachFictionalDocument(kind)}>Use fictional sample file</button>}
      {renderError(kind)}
    </div>
  }

  if (connected && !sessionRestored) return <div className="auth-shell"><main className="auth-card" role="status" aria-live="polite"><h1>Checking your Boardly session…</h1><p>Please wait while Boardly checks your signed-in session.</p></main></div>

  if (screen === 'landing') return <div className={`public-site${signupChoiceOpen ? ' signup-choice-open' : ''}`}>
    <header className="public-header">
      <a className="public-brand" href="#home" aria-label="Boardly home"><img src={boardlyLogo} alt="Boardly" /></a>
      <nav className="public-nav" aria-label="Main navigation">
        <a href="#home">Home</a><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#pricing">Pricing</a>
      </nav>
    </header>
    <main>
      <LandingExperience onSignUp={startRegistration} onLogIn={openLogin} showSignup />
      <section className="landing-proof"><span>ONE CLEAR VIEW OF YOUR PROPERTY</span><div><b>Rooms</b><i /><b>Tenants</b><i /><b>Payments</b><i /><b>Expenses</b><i /><b>Performance</b></div></section>
      <section className="landing-features" id="features">
        <FeatureOrbit />
      </section>
      <ProcessWalkthrough />
      <section className="landing-pricing" id="pricing">
        <div className="pricing-heading">
          <span>STRAIGHTFORWARD PLANS FOR OWNERS</span>
          <h2>Run your boarding house with <em>more clarity.</em></h2>
        </div>
        <div className="pricing-grid">
          {pricingPlans.map((plan) => (
            <article className={`pricing-plan tilt-card${plan.name === 'PREMIUM' ? ' pricing-plan-featured' : ''}`} key={plan.name}>
              {plan.name === 'PREMIUM' && <span className="pricing-popular">Most Popular</span>}
              <div className="pricing-plan-title">
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
              </div>
              <div className="pricing-price"><strong>{plan.price}</strong><span>per month</span></div>
              <ul>
                {plan.features.map((feature, index) => (
                  <li className={index === 0 && plan.name !== 'FREE' ? 'pricing-includes' : ''} key={feature}>
                    <span aria-hidden="true">{index === 0 && plan.name !== 'FREE' ? '↳' : '✓'}</span>{feature}
                  </li>
                ))}
              </ul>
              <button
                className={`pricing-cta${plan.name === 'PREMIUM' ? ' pricing-cta-featured' : ''}`}
                type="button"
                disabled={connected}
                onClick={plan.name === 'FREE'
                  ? startOwnerRegistration
                  : () => setSelectedPlan(plan.name)}
              >
                {connected ? 'Unavailable for pilot' : plan.action}
              </button>
              {plan.name === 'FREE' && <small className="pricing-card-note">No credit card required.</small>}
            </article>
          ))}
        </div>
        <div className="pricing-reassurance">
          <div>
            <h3>Start with the essentials. Grow at your own pace.</h3>
            <p>Begin with the tools you need to manage your boarding house, then upgrade as your needs grow to access expanded financial tools and AI-assisted features.</p>
          </div>
        </div>
      </section>
      {selectedPlan && !connected && <div className="pricing-modal-backdrop" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setSelectedPlan(null)
      }}>
        <section className="pricing-modal" role="dialog" aria-modal="true" aria-labelledby="pricing-modal-title">
          <button className="pricing-modal-close" type="button" aria-label="Close plan confirmation" onClick={() => setSelectedPlan(null)}>×</button>
          <span className="pricing-modal-icon" aria-hidden="true">✓</span>
          <h2 id="pricing-modal-title">You selected the {selectedPlan} plan.</h2>
          <p>Continue through the demo owner signup and synthetic document review to open this plan's sample workspace.</p>
          <small>This is a mock-data preview. No payment or subscription will be created.</small>
          <button className="public-register-button large" type="button" onClick={() => { if (selectedPlan) startPaidPlanSignup(selectedPlan) }}>Create {selectedPlan} demo account</button>
        </section>
      </div>}
    </main>
    {signupChoiceOpen && <div className="signup-choice-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSignupChoiceOpen(false) }}>
      <section className="signup-choice-dialog" role="dialog" aria-modal="true" aria-labelledby="signup-choice-title" ref={signupChoiceDialogRef}>
        <button className="signup-choice-close" type="button" aria-label="Close signup choices" onClick={() => setSignupChoiceOpen(false)}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        <span className="auth-kicker">GET STARTED</span>
        <h2 id="signup-choice-title">Choose an account type</h2>
        <div className="signup-role-options">
          <button className="signup-role-option" type="button" onClick={() => startSignupForRole('renter')}>
            <svg className="signup-role-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.5 10.5 12 4l8.5 6.5v9a.5.5 0 0 1-.5.5h-5.5v-6h-5v6H4a.5.5 0 0 1-.5-.5v-9Z" /></svg>
            <strong>Renter</strong>
            <svg className="signup-role-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          </button>
          <button className="signup-role-option" type="button" onClick={startOwnerRegistration}>
            <svg className="signup-role-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20V5.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1V20M15 9h4a1 1 0 0 1 1 1v10M2.5 20h19" /><path d="M7.5 8h1M11 8h1M7.5 11.5h1M11 11.5h1M7.5 15h1M11 15h1M17 12.5h1M17 16h1" /></svg>
            <strong>Owner</strong>
            <svg className="signup-role-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          </button>
        </div>
      </section>
    </div>}
    <footer className="public-footer"><span>Boardly · Boarding-house management, made clearer.</span><span>Frontend prototype · No real accounts or verification</span></footer>
  </div>

  if (screen === 'pending') return <div className="auth-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={() => { resetMessages(); setScreen('landing') }}>← Back to home</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="pending-page">
      <div className="pending-mark">✓</div><span className="auth-kicker">OWNER APPLICATION</span>
      <h1>Your owner application is being reviewed.</h1>
      <p>Thank you for registering with Boardly. We've received your information and verification documents. Your owner application will remain pending until a future secure verification process is connected.</p>
      <div className="pending-status"><span><i /> Verification Pending</span><small>Frontend preview · No documents were uploaded to a server</small></div>
      <div className="security-notice"><strong>This is not a verification decision.</strong><span>This prototype does not verify identity, approve owner applications, or create an authenticated account.</span></div>
      <button className="public-register-button" type="button" onClick={() => { resetMessages(); setScreen('landing') }}>Back to home</button>
    </main>
  </div>

  if (screen === 'owner-access') return <div className="auth-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={openLogin}>← Back to log in</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="pending-page">
      <div className="pending-mark">i</div><span className="auth-kicker">OWNER ACCESS</span>
      <h1>{connected ? 'Pilot enrollment is invitation-only.' : 'Owner sign-in isn’t connected yet.'}</h1>
      <p>{connected ? 'Sign in with your invited pilot owner account. New owner accounts require an invitation; public registration is unavailable.' : 'This frontend preview cannot authenticate an owner or look up an application status. Choosing “Continue as Owner” does not grant owner access.'}</p>
      {!connected && <><div className="security-notice"><strong>Want to explore the owner screens?</strong><span>Open the public sample dashboard preview. It uses mock data and is not an authenticated owner account.</span></div><button className="public-register-button" type="button" onClick={() => onPreviewOwner('free')}>Preview owner dashboard (mock data)</button></>}
      <button className="auth-back-home owner-access-back" type="button" onClick={openLogin}>Back to log in</button>
    </main>
  </div>

  if (screen === 'owner-register') return <div className="auth-shell owner-signup-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={() => { resetMessages(); setScreen('landing') }}>Back to home</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="auth-card auth-small-card">
      <span className="auth-kicker">OWNER ACCOUNT</span><h1>Create your owner account</h1>
      <p>Continue with fictional documents to preview the owner verification step and dashboard.</p>
      <form className="auth-form" onSubmit={submitOwnerRegistration} noValidate>
        <label className="auth-label">Email<input name="email" type="email" autoComplete="email" required />{renderError('email')}</label>
        {passwordFields()}
        {formMessage && <div className="auth-inline-notice" role="alert">{formMessage}</div>}
        <button className="public-register-button auth-full-button" type="submit">Create account</button>
      </form>
      <p className="auth-switch">Already registered? <button type="button" onClick={openLogin}>Log in</button></p>
      <p className="auth-demo-disclaimer">Account recovery works in connected mode. Demo preview accounts do not have saved credentials.</p>
    </main>
  </div>

  if (screen === 'owner-demo-verification') return <div className="auth-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={() => setScreen('owner-register')}>← Back to signup</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="auth-card auth-small-card">
      <span className="auth-kicker">OWNER VERIFICATION - DEMO</span><h1>Verification preview</h1>
      <p>Public sample identity and business documents were removed. This preview does not collect or verify documents, create an account, or change verification status.</p>
      <p className="auth-demo-disclaimer">Continue to the sample workspace to explore Boardly with fictional data.</p>
      <button className="public-register-button large auth-full-button" type="button" onClick={() => onPreviewOwner(demoSignupPlan)}>Continue to {demoSignupPlan === 'free' ? 'Free' : demoSignupPlan === 'pro' ? 'Pro' : 'Premium'} demo workspace</button>
    </main>
  </div>

  if (screen === 'owner-plan-select') return <div className="auth-shell owner-plan-select-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={() => { setScreen('register'); setOwnerStep(4) }}>Back to review</button><img src={boardlyLogo} alt="Boardly" /></header>
    <section className="landing-pricing owner-plan-selection">
      <div className="pricing-heading">
        <span>OWNER SIGNUP COMPLETE</span>
        <h2>Choose a plan for your <em>sample dashboard.</em></h2>
        <p>Pick Free, Pro, or Premium to open the owner workspace with that plan's sample feature access.</p>
      </div>
      <div className="pricing-grid">
        {pricingPlans.map((plan) => {
          const planCode = plan.name.toLowerCase() as OwnerPlanCode
          return <article className={`pricing-plan tilt-card${plan.name === 'PREMIUM' ? ' pricing-plan-featured' : ''}`} key={plan.name}>
            {plan.name === 'PREMIUM' && <span className="pricing-popular">Most Popular</span>}
            <div className="pricing-plan-title"><h3>{plan.name}</h3><p>{plan.description}</p></div>
            <div className="pricing-price"><strong>{plan.price}</strong><span>per month</span></div>
            <ul>{plan.features.map((feature, index) => <li className={index === 0 && plan.name !== 'FREE' ? 'pricing-includes' : ''} key={feature}><span aria-hidden="true">{index === 0 && plan.name !== 'FREE' ? '↳' : '✓'}</span>{feature}</li>)}</ul>
            <button className={`pricing-cta${plan.name === 'PREMIUM' ? ' pricing-cta-featured' : ''}`} type="button" onClick={() => onPreviewOwner(planCode)}>Open {plan.name} sample dashboard</button>
          </article>
        })}
      </div>
      <p className="pricing-disclaimer">This opens a mock-data preview. Your signup details and documents are not saved, and no payment or subscription is created.</p>
    </section>
  </div>

  if (screen === 'forgot') return <div className="auth-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={openLogin}>← Back to log in</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="auth-card auth-small-card"><span className="auth-kicker">ACCOUNT HELP</span><h1>Password recovery</h1><p>{connected ? 'Enter your account email. If it matches an active account, Boardly will send a one-time reset link.' : 'Password recovery is available in connected mode. This static demo has no account credentials.'}</p>{connected && <form className="auth-form" onSubmit={(event) => void submitPasswordResetRequest(event)} noValidate><label className="auth-label">Email<input name="email" type="email" autoComplete="email" required />{renderError('email')}</label>{formMessage && <div className="auth-inline-notice" role="status">{formMessage}</div>}<button className="public-register-button auth-full-button" type="submit">Send reset link</button></form>}<button className="auth-back-home" type="button" onClick={openLogin}>Return to log in</button></main>
  </div>

  if (screen === 'reset') return <div className="auth-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={openLogin}>← Back to log in</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="auth-card auth-small-card"><span className="auth-kicker">ACCOUNT HELP</span><h1>Choose a new password</h1><p>The reset link works once and expires after 30 minutes.</p>{connected && <form className="auth-form" onSubmit={(event) => void submitPasswordReset(event)} noValidate><label className="auth-label">New password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />{renderError('password')}</label><label className="auth-label">Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />{renderError('confirmPassword')}</label>{formMessage && <div className="auth-inline-notice" role="status">{formMessage}</div>}<button className="public-register-button auth-full-button" type="submit">Update password</button></form>}{!connected && <p>Password reset is unavailable in this static demo.</p>}</main>
  </div>

  if (screen === 'login') return <div className="auth-shell login-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={() => { resetMessages(); setScreen('landing') }}>← Back to home</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className="auth-card login-card">
      <span className="auth-kicker">WELCOME TO BOARDLY</span><h1>Log in to your account</h1>
      <form className="auth-form" onSubmit={submitLogin} noValidate>
        <label className="auth-label">Email<input name="email" type="email" autoComplete="email" required />{renderError('email')}</label>
        {passwordFields(false)}
        {renderError('password')}
        <button className="auth-forgot-link" type="button" onClick={() => setScreen('forgot')}>Forgot password?</button>
        {Object.keys(fieldErrors).length > 0 && <span className="auth-field-error" role="alert">Please correct the highlighted fields.</span>}
        {formMessage && <div className="auth-inline-notice" role="status">{formMessage}</div>}
        <button className="public-register-button auth-full-button" type="submit">Log in</button>
      </form>
      {!connected && <p className="auth-switch">New to Boardly? <button type="button" onClick={startOwnerRegistration}>Create an owner account</button></p>}
    </main>
  </div>

  return <div className="auth-shell">
    <header className="auth-topbar"><button className="auth-back-home" type="button" onClick={() => { setScreen('landing'); startRegistration() }}>Change account type</button><img src={boardlyLogo} alt="Boardly" /></header>
    <main className={`auth-card registration-card${signupRole === 'owner' ? ' owner-registration-card' : ''}`}>
      <span className="auth-kicker">{signupRole === 'owner' ? 'OWNER SIGNUP' : 'RENTER SIGNUP'}</span>
      <h1>{signupRole === 'owner' ? 'Create your owner account' : 'Create your renter account'}</h1>
      <p className="registration-intro">{signupRole === 'owner' ? 'Complete the steps to set up your owner application.' : connected ? 'Create an account to continue to available room listings.' : 'Enter a few details to open the renter preview.'}</p>
      {signupRole === 'owner' && !connected && <p className="auth-demo-disclaimer">Fictional sample details are prefilled for testing. Change them if you want to try your own values.</p>}

      {signupRole === 'renter' ? <section className="registration-form-section">
        <h2>Your details</h2><p>Use an email and password to continue to the room-finder experience.</p>
        <form className="auth-form" onSubmit={submitRenterRegistration} noValidate>
          <label className="auth-label">Nickname<input name="nickname" autoComplete="nickname" required minLength={2} maxLength={30} />{renderError('nickname')}</label>
          <label className="auth-label">Email<input name="email" type="email" autoComplete="email" required />{renderError('email')}</label>
          {passwordFields()}
          {Object.keys(fieldErrors).length > 0 && <span className="auth-field-error" role="alert">Please correct the highlighted fields before continuing.</span>}
          <button className="public-register-button auth-full-button" type="submit">{connected ? 'Create renter account' : 'Open renter preview'}</button>
        </form>
      </section> : <>
        <div className="owner-stepper" aria-label="Owner application steps">
          {['Account', 'Property', 'Documents', 'Review'].map((label, index) => {
            const stepNumber = index + 1
            const isDone = ownerStep > stepNumber
            const isCurrent = ownerStep === stepNumber
            return <div className={`owner-step${isDone ? ' done' : ''}${isCurrent ? ' current' : ''}`} key={label}><span>{isDone ? '✓' : stepNumber}</span><small>{label}</small></div>
          })}
        </div>
        {ownerStep === 1 && <section className="registration-form-section">
          <h2>Owner details</h2><p>Add your contact details to start the owner application.</p>
          <form className="auth-form owner-form-grid" onSubmit={continueOwnerAccount} noValidate>
            <label className="auth-label">Full name<input name="fullName" autoComplete="name" required defaultValue={!connected ? (ownerAccount.fullName || demoOwnerAccount.fullName) : ownerAccount.fullName} />{renderError('fullName')}</label>
            <label className="auth-label">Nickname<input name="nickname" autoComplete="nickname" required minLength={2} maxLength={30} defaultValue={!connected ? (ownerAccount.nickname || demoOwnerAccount.nickname) : ownerAccount.nickname} />{renderError('nickname')}</label>
            <label className="auth-label">Email<input name="email" type="email" autoComplete="email" required defaultValue={!connected ? (ownerAccount.email || demoOwnerAccount.email) : ownerAccount.email} />{renderError('email')}</label>
            <label className="auth-label">Phone number<input name="phone" type="tel" autoComplete="tel" required placeholder="09XXXXXXXXX or +639XXXXXXXXX" defaultValue={!connected ? (ownerAccount.phone || demoOwnerAccount.phone) : ownerAccount.phone} />{renderError('phone')}</label>
            {passwordFields(true, !connected)}
            {Object.keys(fieldErrors).length > 0 && <span className="auth-field-error owner-form-wide" role="alert">Please correct the highlighted fields to continue.</span>}
            <button className="public-register-button auth-full-button owner-form-wide" type="submit">Continue to property details <span>→</span></button>
          </form>
        </section>}
        {ownerStep === 2 && <section className="registration-form-section">
          <h2>Boarding-house information</h2><p>Tell us about the property you operate. Please provide realistic details.</p>
          <form className="auth-form owner-form-grid" onSubmit={continuePropertyDetails} noValidate>
            <label className="auth-label owner-form-wide">Boarding-house name<input name="propertyName" required defaultValue={property.name || (!connected ? demoOwnerProperty.name : '')} />{renderError('propertyName')}</label>
            <label className="auth-label owner-form-wide">Complete property address<input name="address" autoComplete="street-address" required defaultValue={property.address || (!connected ? demoOwnerProperty.address : '')} />{renderError('address')}</label>
            <label className="auth-label">City / municipality<input name="city" required defaultValue={property.city || (!connected ? demoOwnerProperty.city : '')} />{renderError('city')}</label>
            <label className="auth-label">Province<input name="province" required defaultValue={property.province || (!connected ? demoOwnerProperty.province : '')} />{renderError('province')}</label>
            <label className="auth-label">Number of rooms<select name="roomCount" required defaultValue={property.roomCount || (!connected ? demoOwnerProperty.roomCount : '')}><option value="">Select range</option><option>1–5</option><option>6–10</option><option>11–20</option><option>21+</option></select>{renderError('roomCount')}</label>
            <label className="auth-label">Property type<select name="propertyType" required defaultValue={property.propertyType || (!connected ? demoOwnerProperty.propertyType : '')}><option value="">Select type</option><option>Boarding House</option><option>Dormitory</option><option>Bedspace</option><option>Other</option></select>{renderError('propertyType')}</label>
            <label className="auth-label owner-form-wide">Monthly rental price range<select name="rentRange" required defaultValue={property.rentRange || (!connected ? demoOwnerProperty.rentRange : '')}><option value="">Select a range</option><option>Below ₱5,000</option><option>₱5,000–₱8,000</option><option>₱8,001–₱12,000</option><option>₱12,001–₱20,000</option><option>Above ₱20,000</option></select>{renderError('rentRange')}</label>
            <label className="auth-label owner-form-wide">Boarding-house description<textarea name="description" minLength={25} maxLength={500} rows={4} required defaultValue={property.description || (!connected ? demoOwnerProperty.description : '')} placeholder="Describe your rooms, shared spaces, and what makes the property a good place to stay." />{renderError('description')}<small>At least 25 characters; up to 500.</small></label>
            {Object.keys(fieldErrors).length > 0 && <span className="auth-field-error owner-form-wide" role="alert">Please correct the highlighted property details.</span>}
            <div className="owner-form-actions owner-form-wide"><button className="auth-secondary-button" type="button" onClick={() => { setOwnerStep(1); resetMessages() }}>Back</button><button className="public-register-button" type="submit">Continue to verification <span>→</span></button></div>
          </form>
        </section>}
        {ownerStep === 3 && <section className="registration-form-section">
          <h2>Verification documents</h2><p>Select the documents requested below. Files remain in this page's memory; they are not uploaded or verified in this prototype.</p>
          <div className="document-upload-list">
            {documentUpload('governmentId', 'National ID or government-issued ID', true)}
            {documentUpload('ownershipProof', 'Proof of ownership or authorization to operate', true)}
            {documentUpload('permit', 'Business or property permit', false)}
          </div>
          <div className="security-notice"><strong>Your documents will be reviewed after submission.</strong><span>Verification Pending. This frontend does not inspect, verify, or approve identity or property documents.</span></div>
          <div className="owner-form-actions"><button className="auth-secondary-button" type="button" onClick={() => { setOwnerStep(2); resetMessages() }}>Back</button><button className="public-register-button" type="button" onClick={goToReview}>Review application <span>→</span></button></div>
        </section>}
        {ownerStep === 4 && <section className="registration-form-section">
          <h2>Review your application</h2><p>Check the information before submitting it for future review.</p>
          <form className="auth-form" onSubmit={submitOwnerApplication} noValidate>
            <div className="review-section"><h3>Account information</h3><dl><div><dt>Full name</dt><dd>{ownerAccount.fullName}</dd></div><div><dt>Nickname</dt><dd>{ownerAccount.nickname}</dd></div><div><dt>Email</dt><dd>{ownerAccount.email}</dd></div><div><dt>Phone</dt><dd>{ownerAccount.phone}</dd></div></dl></div>
            <div className="review-section"><h3>Property information</h3><dl><div><dt>Boarding house</dt><dd>{property.name}</dd></div><div><dt>Address</dt><dd>{property.address}, {property.city}, {property.province}</dd></div><div><dt>Number of rooms</dt><dd>{property.roomCount}</dd></div><div><dt>Property type</dt><dd>{property.propertyType}</dd></div><div><dt>Rental range</dt><dd>{property.rentRange}</dd></div></dl></div>
            <div className="review-section"><h3>Verification documents</h3><dl><div><dt>National / government ID</dt><dd>{documents.governmentId ? `Selected · ${documents.governmentId.name}` : 'Not uploaded'}</dd></div><div><dt>Ownership / authorization</dt><dd>{documents.ownershipProof ? `Selected · ${documents.ownershipProof.name}` : 'Not uploaded'}</dd></div><div><dt>Business / property permit</dt><dd>{documents.permit ? `Selected · ${documents.permit.name}` : 'Not provided (optional)'}</dd></div></dl></div>
            <label className="confirm-accuracy"><input type="checkbox" checked={confirmedAccurate} onChange={(event) => setConfirmedAccurate(event.target.checked)} /><span>I confirm that the information I provided is accurate.</span></label>
            {renderError('confirmation')}
            {formMessage && <div className="auth-inline-notice" role="status">{formMessage}</div>}
            <div className="owner-form-actions"><button className="auth-secondary-button" type="button" onClick={() => { setOwnerStep(3); resetMessages() }}>Back</button>{formMessage && !connected ? <button className="public-register-button" type="button" onClick={() => onPreviewOwner(demoSignupPlan)}>Continue to {demoSignupPlan === 'free' ? 'Free' : demoSignupPlan === 'pro' ? 'Pro' : 'Premium'} sample workspace</button> : <button className="public-register-button" type="submit">Finish demo review</button>}</div>
          </form>
        </section>}
      </>}
      <p className="auth-switch">Already have an account? <button type="button" onClick={openLogin}>Log in</button></p>
    </main>
  </div>
}

export default AuthExperience
