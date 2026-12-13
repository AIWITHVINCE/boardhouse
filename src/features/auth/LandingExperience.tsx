import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import boardlyLogo from '../../assets/boardly-logo.png'
import '../../styles/LandingExperience.css'

declare global {
  interface Window { THREE?: any }
}

type Props = { onSignUp: () => void; onLogIn: () => void; showSignup: boolean }
type OrbitControls = {
  rotation: number
  momentum: number
  hoveredIndex: number
  dragging: boolean
  pointerId: number | null
  startX: number
  lastX: number
  lastTime: number
  moved: boolean
  pressTarget: EventTarget | null
}
type DashboardSample = {
  month: string
  rooms: { occupied: number; vacant: number; reserved: number }
  months: string[]
  rent: number[]
  rentStatus: { paid: number; due: number; overdue: number }
  kpis: { tenants: number; rooms: number; vacant: number; collected: number; income: number; outstanding: number; expenses: number; profit: number }
  roomMap: string[]
}

// Replace this one sample object when connecting the landing preview to real data.
const SAMPLE_DATA: DashboardSample = {
  month: 'December 2026',
  rooms: { occupied: 10, vacant: 3, reserved: 0 },
  months: ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'],
  rent: [34000, 42000, 39000, 51000, 48000, 53500],
  rentStatus: { paid: 7, due: 2, overdue: 1 },
  kpis: { tenants: 10, rooms: 13, vacant: 3, collected: 53500, income: 68000, outstanding: 14500, expenses: 25500, profit: 42500 },
  roomMap: ['occupied', 'occupied', 'vacant', 'occupied', 'occupied', 'occupied', 'occupied', 'vacant', 'occupied', 'occupied', 'occupied', 'vacant', 'occupied'],
}

const CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
let threePromise: Promise<any> | null = null

function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE)
  if (!threePromise) threePromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = CDN_URL
    script.async = true
    script.onload = () => window.THREE ? resolve(window.THREE) : reject(new Error('Three.js did not initialize'))
    script.onerror = () => { threePromise = null; script.remove(); reject(new Error('Three.js could not be loaded')) }
    script.crossOrigin = 'anonymous'
    document.head.appendChild(script)
  })
  return threePromise
}

function DashboardCards({ opened, orbitControls }: { opened: boolean; orbitControls: MutableRefObject<OrbitControls> }) {
  const cardDeckRef = useRef<HTMLDivElement>(null)
  const spreadRef = useRef(0)
  const spreadVelocityRef = useRef(0)
  const totalRooms = SAMPLE_DATA.rooms.occupied + SAMPLE_DATA.rooms.vacant + SAMPLE_DATA.rooms.reserved
  const occupancy = Math.round(SAMPLE_DATA.rooms.occupied / totalRooms * 100)
  const rentMax = Math.max(...SAMPLE_DATA.rent)
  const tenantTotal = SAMPLE_DATA.rentStatus.paid + SAMPLE_DATA.rentStatus.due + SAMPLE_DATA.rentStatus.overdue
  const [chartProgress, setChartProgress] = useState(0)
  const [orbitEnabled, setOrbitEnabled] = useState(() => window.matchMedia('(min-width: 901px)').matches)
  const [motionReduced, setMotionReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const orbitQuery = window.matchMedia('(min-width: 901px)')
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { setOrbitEnabled(orbitQuery.matches); setMotionReduced(motionQuery.matches) }
    orbitQuery.addEventListener('change', update)
    motionQuery.addEventListener('change', update)
    return () => { orbitQuery.removeEventListener('change', update); motionQuery.removeEventListener('change', update) }
  }, [])
  useEffect(() => {
    if (!opened) { setChartProgress(0); return }
    setChartProgress(0)
    if (motionReduced) {
      setChartProgress(1)
      return
    }
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min((now - start) / 700, 1)
      const eased = 1 - (1 - progress) ** 3
      setChartProgress(eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [opened, motionReduced])
  useEffect(() => {
    const deck = cardDeckRef.current
    const stage = deck?.parentElement
    if (!deck || !stage) return
    const cards = Array.from(deck.querySelectorAll<HTMLElement>('.laptop-card'))
    const clearInlineOrbit = () => cards.forEach((card) => {
      card.style.removeProperty('left'); card.style.removeProperty('top'); card.style.removeProperty('opacity')
      card.style.removeProperty('transform'); card.style.removeProperty('filter'); card.style.removeProperty('z-index')
    })

    if (!orbitEnabled) {
      clearInlineOrbit()
      spreadRef.current = opened ? 1 : 0
      return
    }

    if (motionReduced) {
      spreadRef.current = opened ? 1 : 0
      const box = stage.getBoundingClientRect()
      const radiusX = Math.max(0, Math.min(box.width * 0.36, (box.width - 278) / 2))
      const radiusY = Math.min(box.height * 0.3, Math.max(65, (box.height - 185) / 2))
      cards.forEach((card, index) => {
        const angle = index * Math.PI / 2 + Math.PI / 2
        const depth = (Math.sin(angle) + 1) / 2
        const z = (depth - 0.5) * 260
        card.style.left = '50%'; card.style.top = '50%'
        card.style.opacity = opened ? String(0.38 + depth * 0.62) : '0'
        card.style.filter = `blur(${(1 - depth) * 2.4}px)`
        card.style.zIndex = depth < 0.42 ? '1' : String(3 + Math.round(depth * 20))
        card.style.transform = `translate3d(${Math.cos(angle) * radiusX}px, ${Math.sin(angle) * radiusY}px, ${z}px) translate(-50%, -50%) scale(${0.7 + 0.3 * depth})`
      })
      return
    }

    let frame = 0
    let previousTime = 0
    const target = opened ? 1 : 0
    const baseSpeed = Math.PI * 2 / 24
    const animate = (now: number) => {
      const delta = previousTime ? Math.min((now - previousTime) / 1000, 0.05) : 0
      previousTime = now
      const controls = orbitControls.current
      const spring = 38
      const damping = 11
      const acceleration = (target - spreadRef.current) * spring - spreadVelocityRef.current * damping
      spreadVelocityRef.current += acceleration * delta
      spreadRef.current += spreadVelocityRef.current * delta
      if (Math.abs(target - spreadRef.current) < 0.002 && Math.abs(spreadVelocityRef.current) < 0.012) {
        spreadRef.current = target
        spreadVelocityRef.current = 0
      }

      if (target > 0) {
        if (controls.hoveredIndex >= 0 && !controls.dragging) {
          const frontAngle = Math.PI / 2 - controls.hoveredIndex * Math.PI / 2
          const difference = Math.atan2(Math.sin(frontAngle - controls.rotation), Math.cos(frontAngle - controls.rotation))
          controls.rotation += difference * Math.min(delta * 3.5, 1)
          controls.momentum *= Math.exp(-delta * 8)
        } else if (!controls.dragging) {
          controls.momentum *= Math.exp(-delta * 0.8)
          controls.rotation += (baseSpeed + controls.momentum) * delta
        }
      }

      const bounds = stage.getBoundingClientRect()
      const radiusX = Math.max(0, Math.min(bounds.width * 0.36, (bounds.width - 278) / 2))
      const radiusY = Math.min(bounds.height * 0.3, Math.max(65, (bounds.height - 185) / 2))
      const spread = spreadRef.current
      cards.forEach((card, index) => {
        const angle = controls.rotation + index * Math.PI / 2
        const sin = Math.sin(angle)
        const depth = (sin + 1) / 2
        const scale = (0.7 + 0.3 * depth) * (0.46 + 0.54 * spread)
        const x = Math.cos(angle) * radiusX * spread
        const y = sin * radiusY * spread
        const z = (depth - 0.5) * 260 - (1 - spread) * 190
        card.style.left = '50%'; card.style.top = '50%'
        card.style.opacity = String(spread * (0.38 + depth * 0.62))
        card.style.filter = `blur(${(1 - depth) * 2.4}px)`
        card.style.zIndex = depth < 0.42 ? '1' : String(3 + Math.round(depth * 20))
        card.style.transform = `translate3d(${x}px, ${y}px, ${z}px) translate(-50%, -50%) scale(${scale})`
      })

      if (target === 0 && spread === 0) {
        frame = 0
        return
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => { if (frame) cancelAnimationFrame(frame) }
  }, [opened, orbitControls, orbitEnabled, motionReduced])
  const occupiedStop = SAMPLE_DATA.rooms.occupied / totalRooms * 100 * chartProgress
  const vacantStop = (SAMPLE_DATA.rooms.occupied + SAMPLE_DATA.rooms.vacant) / totalRooms * 100 * chartProgress
  const totalStop = 100 * chartProgress
  const enterCard = (index: number) => { if (!orbitControls.current.dragging) orbitControls.current.hoveredIndex = index }
  const leaveCard = (index: number) => { if (orbitControls.current.hoveredIndex === index) orbitControls.current.hoveredIndex = -1 }
  return <div ref={cardDeckRef} className={`laptop-cards${opened ? ' is-open' : ''}`} aria-label="Boardly dashboard sample data" aria-hidden={!opened}>
    <article className="laptop-card occupancy-card" tabIndex={opened ? 0 : -1} onPointerEnter={(event) => { if (event.pointerType !== 'touch') enterCard(0) }} onFocus={() => enterCard(0)} onBlur={() => leaveCard(0)}><header><div><small>ROOM OVERVIEW</small><h2>Occupancy</h2></div><span className="sample-chip">SAMPLE</span></header>
      <div className="occupancy-content"><div className="donut-chart" style={{ background: `conic-gradient(#168f83 0 ${occupiedStop}%, #68bd83 ${occupiedStop}% ${vacantStop}%, #c2e69c ${vacantStop}% ${totalStop}%, transparent ${totalStop}% 100%)` }}><div><strong>{occupancy}%</strong><small>occupied</small></div></div>
        <ul className="chart-legend"><li><i className="teal-dot" />Occupied <b>{SAMPLE_DATA.rooms.occupied}</b></li><li><i className="blue-dot" />Vacant <b>{SAMPLE_DATA.rooms.vacant}</b></li><li><i className="amber-dot" />Reserved <b>{SAMPLE_DATA.rooms.reserved}</b></li></ul></div>
    </article>
    <article className="laptop-card rent-chart-card" tabIndex={opened ? 0 : -1} onPointerEnter={(event) => { if (event.pointerType !== 'touch') enterCard(1) }} onFocus={() => enterCard(1)} onBlur={() => leaveCard(1)}><header><div><small>THIS MONTH</small><h2>Monthly income</h2></div><span className="sample-chip">SAMPLE</span></header><strong className="card-total">₱{SAMPLE_DATA.kpis.income.toLocaleString()}</strong>
      <div className="bar-chart" role="img" aria-label={`Rent collected for six months: ${SAMPLE_DATA.rent.map((value, index) => `${SAMPLE_DATA.months[index]} ₱${value.toLocaleString()}`).join(', ')}`}>
        {SAMPLE_DATA.rent.map((value, index) => <div className="bar-column" key={SAMPLE_DATA.months[index]}><span>{(value / 1000).toFixed(0)}k</span><i className={index === SAMPLE_DATA.rent.length - 1 ? 'latest' : ''} style={{ height: `${Math.max(value / rentMax * 100, 8)}%` }} /><small>{SAMPLE_DATA.months[index]}</small></div>)}
      </div>
    </article>
    <article className="laptop-card status-card" tabIndex={opened ? 0 : -1} onPointerEnter={(event) => { if (event.pointerType !== 'touch') enterCard(2) }} onFocus={() => enterCard(2)} onBlur={() => leaveCard(2)}><header><div><small>NEEDS FOLLOW-UP</small><h2>Outstanding</h2></div><span className="sample-chip">SAMPLE</span></header><strong className="card-total">₱{SAMPLE_DATA.kpis.outstanding.toLocaleString()}</strong>
      <div className="stacked-rent" role="img" aria-label={`${SAMPLE_DATA.rentStatus.paid} paid, ${SAMPLE_DATA.rentStatus.due} due soon, ${SAMPLE_DATA.rentStatus.overdue} overdue tenants`}><i style={{ width: `${SAMPLE_DATA.rentStatus.paid / tenantTotal * 100 * chartProgress}%` }} /><i style={{ width: `${SAMPLE_DATA.rentStatus.due / tenantTotal * 100 * chartProgress}%` }} /><i style={{ width: `${SAMPLE_DATA.rentStatus.overdue / tenantTotal * 100 * chartProgress}%` }} /></div>
      <ul className="status-legend"><li><i className="teal-dot" />Paid <b>{SAMPLE_DATA.rentStatus.paid}</b></li><li><i className="amber-dot" />Due soon <b>{SAMPLE_DATA.rentStatus.due}</b></li><li><i className="coral-dot" />Overdue <b>{SAMPLE_DATA.rentStatus.overdue}</b></li></ul><small className="status-note">3 payments need your attention</small>
    </article>
    <article className="laptop-card rooms-card" tabIndex={opened ? 0 : -1} onPointerEnter={(event) => { if (event.pointerType !== 'touch') enterCard(3) }} onFocus={() => enterCard(3)} onBlur={() => leaveCard(3)}><header><div><small>THIS MONTH</small><h2>Estimated net profit</h2></div><span className="sample-chip">SAMPLE</span></header>
      <strong className="card-total">₱{SAMPLE_DATA.kpis.profit.toLocaleString()}</strong><p className="profit-note">Income less recorded expenses</p><div className="profit-summary"><span>Income <b>₱{(SAMPLE_DATA.kpis.income / 1000).toFixed(0)}k</b></span><span>Expenses <b>₱{(SAMPLE_DATA.kpis.expenses / 1000).toFixed(1)}k</b></span></div>
    </article>
  </div>
}

export default function LandingExperience({ onSignUp, onLogIn, showSignup }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const openedRef = useRef(false)
  const orbitControls = useRef<OrbitControls>({ rotation: 0, momentum: 0, hoveredIndex: -1, dragging: false, pointerId: null, startX: 0, lastX: 0, lastTime: 0, moved: false, pressTarget: null })
  const redrawScreenRef = useRef<((isOpen: boolean) => void) | null>(null)
  const [opened, setOpened] = useState(false)
  const [sceneError, setSceneError] = useState(false)

  useEffect(() => {
    let disposed = false
    let frame = 0
    let renderer: any
    let cleanup: () => void = () => {}
    void loadThree().then((THREE) => {
      if (disposed || !canvasRef.current) return
      const canvas = canvasRef.current
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
      camera.position.set(0, 3.4, 8.8)
      camera.lookAt(0, 1, 0)
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.outputEncoding = THREE.sRGBEncoding
      renderer.setClearColor(0x000000, 0)
      scene.add(new THREE.HemisphereLight(0xc3fcff, 0x11172d, 1.6))
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.4); keyLight.position.set(-3, 6, 5); scene.add(keyLight)
      const rimLight = new THREE.PointLight(0x24d8c1, 30, 12); rimLight.position.set(0, 1, -2); scene.add(rimLight)
      const laptop = new THREE.Group(); scene.add(laptop)
      const metal = new THREE.MeshStandardMaterial({ color: 0x8796a5, metalness: 0.86, roughness: 0.28 })
      const darkMetal = new THREE.MeshStandardMaterial({ color: 0x273544, metalness: 0.72, roughness: 0.36 })
      const keyMat = new THREE.MeshStandardMaterial({ color: 0x101c2a, metalness: 0.25, roughness: 0.56 })
      const roundedShape = (width: number, height: number, radius: number) => {
        const x0 = -width / 2, x1 = width / 2, y0 = -height / 2, y1 = height / 2
        const shape = new THREE.Shape()
        shape.moveTo(x0 + radius, y0); shape.lineTo(x1 - radius, y0); shape.absarc(x1 - radius, y0 + radius, radius, -Math.PI / 2, 0)
        shape.lineTo(x1, y1 - radius); shape.absarc(x1 - radius, y1 - radius, radius, 0, Math.PI / 2)
        shape.lineTo(x0 + radius, y1); shape.absarc(x0 + radius, y1 - radius, radius, Math.PI / 2, Math.PI)
        shape.lineTo(x0, y0 + radius); shape.absarc(x0 + radius, y0 + radius, radius, Math.PI, Math.PI * 1.5)
        shape.closePath()
        return shape
      }
      const baseGeometry = new THREE.ExtrudeGeometry(roundedShape(4.15, 2.75, 0.13), { depth: 0.11, bevelEnabled: true, bevelSegments: 3, bevelThickness: 0.025, bevelSize: 0.035, curveSegments: 8 })
      baseGeometry.rotateX(-Math.PI / 2)
      const base = new THREE.Mesh(baseGeometry, metal)
      base.position.y = -0.055; laptop.add(base)
      const bevel = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.055, 2.65), darkMetal); bevel.position.set(0, -0.085, 0); laptop.add(bevel)
      const keyboard = new THREE.Group(); keyboard.position.set(0, 0.09, 0.19); laptop.add(keyboard)
      for (let row = 0; row < 4; row++) for (let col = 0; col < 13; col++) {
        const key = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.035, 0.19), keyMat)
        key.position.set(-1.29 + col * 0.215, 0, -0.48 + row * 0.22); keyboard.add(key)
      }
      const trackpad = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.018, 0.66), new THREE.MeshStandardMaterial({ color: 0x6f7f8d, metalness: 0.65, roughness: 0.38 }))
      trackpad.position.set(0, 0.09, 0.91); laptop.add(trackpad)
      const hinge = new THREE.Group(); hinge.position.set(0, 0.08, -1.26); laptop.add(hinge)
      const lidGeometry = new THREE.ExtrudeGeometry(roundedShape(4.05, 2.43, 0.11), { depth: 0.13, bevelEnabled: true, bevelSegments: 3, bevelThickness: 0.018, bevelSize: 0.025, curveSegments: 8 })
      const lid = new THREE.Mesh(lidGeometry, metal); lid.position.set(0, 1.22, -0.065); hinge.add(lid)
      const screenMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.76, 2.15), screenMaterial); screen.position.set(0, 1.22, 0.086); hinge.add(screen)
      const screenCanvas = document.createElement('canvas'); screenCanvas.width = 1200; screenCanvas.height = 680
      const ctx = screenCanvas.getContext('2d')!
      const texture = new THREE.CanvasTexture(screenCanvas); texture.encoding = THREE.sRGBEncoding; screenMaterial.map = texture
      const logoImage = new Image()
      logoImage.src = boardlyLogo
      const drawScreen = (isOpen: boolean) => {
        const gradient = ctx.createLinearGradient(0, 0, 1200, 680); gradient.addColorStop(0, '#101f36'); gradient.addColorStop(1, '#0e3039')
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1200, 680)
        if (isOpen) {
          ctx.fillStyle = '#081923'; ctx.fillRect(0, 0, 112, 680)
          ctx.strokeStyle = '#1c3540'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(112, 0); ctx.lineTo(112, 680); ctx.stroke()
          if (logoImage.complete && logoImage.naturalWidth) ctx.drawImage(logoImage, 16, 13, 80, 80)
          ctx.fillStyle = '#8ca4b0'; ctx.font = '15px Arial'; ctx.fillText('Dashboard', 18, 145); ctx.fillText('Rooms', 18, 185); ctx.fillText('Tenants', 18, 225); ctx.fillText('Payments', 18, 265)
        } else if (logoImage.complete && logoImage.naturalWidth) ctx.drawImage(logoImage, 45, 14, 155, 155)
        if (isOpen) {
          const roomTotal = SAMPLE_DATA.rooms.occupied + SAMPLE_DATA.rooms.vacant + SAMPLE_DATA.rooms.reserved
          const panel = (x: number, y: number, w: number, h: number) => { ctx.fillStyle = '#0d202b'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = '#24505a'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h) }
          ctx.fillStyle = '#a7bcc7'; ctx.font = '22px Arial'; ctx.fillText('SATURDAY, DECEMBER 12, 2026', 132, 61)
          ctx.fillStyle = '#f2f7fb'; ctx.font = '700 42px Arial'; ctx.fillText('Welcome, Jamie', 132, 112)
          ctx.fillStyle = '#9db2bf'; ctx.font = '21px Arial'; ctx.fillText('Here’s what’s happening at your property today.', 132, 146)
          const metrics = [
            ['OCCUPANCY', `${Math.round(SAMPLE_DATA.rooms.occupied / roomTotal * 100)}%`, '10 of 13 rooms'],
            ['MONTHLY INCOME', `₱${SAMPLE_DATA.kpis.income.toLocaleString()}`, 'Expected this month'],
            ['OUTSTANDING', `₱${SAMPLE_DATA.kpis.outstanding.toLocaleString()}`, '3 payments need attention'],
            ['EST. NET PROFIT', `₱${SAMPLE_DATA.kpis.profit.toLocaleString()}`, '₱25,500 in expenses'],
          ]
          metrics.forEach(([label, value, foot], index) => {
            const x = 132 + index * 250
            panel(x, 182, 230, 112)
            ctx.fillStyle = '#a5bac5'; ctx.font = '17px Arial'; ctx.fillText(label, x + 15, 210)
            ctx.fillStyle = '#f2f7fb'; ctx.font = '700 27px Arial'; ctx.fillText(value, x + 15, 250)
            ctx.fillStyle = '#8fa8b4'; ctx.font = '14px Arial'; ctx.fillText(foot, x + 15, 275)
          })
          panel(132, 312, 650, 310); panel(798, 312, 240, 310)
          ctx.fillStyle = '#f2f7fb'; ctx.font = '700 24px Arial'; ctx.fillText('Income & expenses', 152, 350)
          ctx.fillStyle = '#9db2bf'; ctx.font = '16px Arial'; ctx.fillText('A look at your property’s finances', 152, 378)
          ctx.fillStyle = '#8fa8b4'; ctx.font = '14px Arial'; ctx.fillText('TOTAL INCOME', 154, 420); ctx.fillText('TOTAL EXPENSES', 285, 420)
          ctx.fillStyle = '#f2f7fb'; ctx.font = '700 20px Arial'; ctx.fillText(`₱${SAMPLE_DATA.kpis.collected.toLocaleString()}`, 154, 448); ctx.fillText(`₱${SAMPLE_DATA.kpis.expenses.toLocaleString()}`, 285, 448)
          ctx.strokeStyle = '#248df1'; ctx.lineWidth = 4; ctx.beginPath()
          SAMPLE_DATA.rent.forEach((amount, index) => { const x = 158 + index * 100; const y = 564 - (amount / 60000) * 90; if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y) })
          ctx.stroke(); ctx.strokeStyle = '#c1a5e9'; ctx.beginPath()
          SAMPLE_DATA.rent.forEach((amount, index) => { const x = 158 + index * 100; const y = 599 - (amount / 60000) * 45; if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y) })
          ctx.stroke()
          ctx.fillStyle = '#f2f7fb'; ctx.font = '700 23px Arial'; ctx.fillText('Room overview', 818, 350)
          ctx.fillStyle = '#9db2bf'; ctx.font = '16px Arial'; ctx.fillText('Your rooms at a glance', 818, 378)
          ctx.beginPath(); ctx.arc(918, 485, 58, 0, Math.PI * 2); ctx.strokeStyle = '#178f83'; ctx.lineWidth = 18; ctx.stroke()
          ctx.beginPath(); ctx.arc(918, 485, 58, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * SAMPLE_DATA.rooms.occupied / roomTotal); ctx.strokeStyle = '#a7e6ad'; ctx.lineWidth = 18; ctx.stroke()
          ctx.fillStyle = '#eaf7f1'; ctx.font = '700 24px Arial'; ctx.textAlign = 'center'; ctx.fillText('13', 918, 483)
          ctx.font = '14px Arial'; ctx.fillText('Total rooms', 918, 505); ctx.textAlign = 'left'
          ctx.fillStyle = '#70c391'; ctx.fillRect(837, 570, 174, 34); ctx.fillStyle = '#0e322e'; ctx.font = '14px Arial'; ctx.fillText('3 rooms available', 858, 592)
        } else {
          ctx.fillStyle = '#d4e5ed'; ctx.font = '28px Arial'; ctx.fillText('A clearer view of your boarding house', 58, 160)
          ctx.fillStyle = '#49d5be'; ctx.beginPath(); ctx.arc(600, 350, 68, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = '#102735'; ctx.beginPath(); ctx.moveTo(582, 313); ctx.lineTo(582, 387); ctx.lineTo(640, 350); ctx.closePath(); ctx.fill()
          ctx.fillStyle = '#9db4c1'; ctx.font = '24px Arial'; ctx.textAlign = 'center'; ctx.fillText('Click to open your dashboard', 600, 485); ctx.textAlign = 'left'
        }
        texture.needsUpdate = true
      }
      redrawScreenRef.current = drawScreen
      logoImage.onload = () => drawScreen(openedRef.current)
      drawScreen(openedRef.current)
      const hitTargets = [base, lid, screen]
      const raycaster = new THREE.Raycaster()
      const mouse = new THREE.Vector2()
      const stage = stageRef.current
      const resize = () => { const rect = canvas.getBoundingClientRect(); if (!rect.width || !rect.height) return; renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix() }
      const pointer = (event: PointerEvent) => { const rect = canvas.getBoundingClientRect(); mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1; pointerRef.current = { x: mouse.x, y: mouse.y }; raycaster.setFromCamera(mouse, camera); canvas.style.cursor = raycaster.intersectObjects(hitTargets, true).length ? 'pointer' : 'grab' }
      const orbitDown = (event: PointerEvent) => {
        if (event.button !== 0) return
        const controls = orbitControls.current
        controls.pointerId = event.pointerId
        controls.startX = event.clientX
        controls.lastX = event.clientX
        controls.lastTime = performance.now()
        controls.moved = false
        controls.pressTarget = event.target
        controls.dragging = openedRef.current && window.matchMedia('(min-width: 901px)').matches && !(event.target instanceof Element && event.target.closest('button'))
        if (controls.dragging && stage?.setPointerCapture) {
          try { stage.setPointerCapture(event.pointerId) } catch { /* Pointer capture can be unavailable in embedded previews. */ }
        }
      }
      const orbitMove = (event: PointerEvent) => {
        const controls = orbitControls.current
        if (!controls.dragging || controls.pointerId !== event.pointerId || !stage) return
        const now = performance.now()
        const bounds = stage.getBoundingClientRect()
        const radiusX = Math.max(100, bounds.width * 0.36)
        const deltaX = event.clientX - controls.lastX
        const deltaTime = Math.max((now - controls.lastTime) / 1000, 0.008)
        if (Math.abs(event.clientX - controls.startX) > 4) controls.moved = true
        if (controls.moved) {
          controls.rotation += deltaX / radiusX
          controls.momentum = Math.max(-2.5, Math.min(2.5, deltaX / deltaTime / radiusX - Math.PI * 2 / 24))
          event.preventDefault()
        }
        controls.lastX = event.clientX
        controls.lastTime = now
      }
      const orbitUp = (event: PointerEvent) => {
        const controls = orbitControls.current
        if (controls.pointerId !== event.pointerId) return
        const moved = controls.moved
        const pressTarget = controls.pressTarget
        if (controls.dragging && stage?.hasPointerCapture?.(event.pointerId)) {
          try { stage.releasePointerCapture(event.pointerId) } catch { /* Capture may already have been released by the browser. */ }
        }
        controls.dragging = false
        controls.pointerId = null
        controls.pressTarget = null
        if (moved || (pressTarget instanceof Element && pressTarget.closest('.laptop-card, button'))) return
        const rect = canvas.getBoundingClientRect()
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
        raycaster.setFromCamera(mouse, camera)
        if (raycaster.intersectObjects(hitTargets, true).length) setOpened((value) => !value)
      }
      const orbitLeave = () => { if (!orbitControls.current.dragging) orbitControls.current.hoveredIndex = -1 }
      const observer = new ResizeObserver(resize); observer.observe(canvas); resize()
      canvas.addEventListener('pointermove', pointer)
      stage?.addEventListener('pointerdown', orbitDown)
      stage?.addEventListener('pointerleave', orbitLeave)
      window.addEventListener('pointermove', orbitMove, { passive: false })
      window.addEventListener('pointerup', orbitUp)
      window.addEventListener('pointercancel', orbitUp)
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const start = performance.now()
      const animate = (now: number) => {
        const seconds = (now - start) / 1000
        if (!reduced) { laptop.position.y = Math.sin(seconds * 0.8) * 0.12; const targetY = openedRef.current ? -0.16 : pointerRef.current.x * 0.11 - 0.1 + Math.sin(seconds * 0.42) * 0.035; laptop.rotation.y += (targetY - laptop.rotation.y) * 0.025; laptop.rotation.x += ((openedRef.current ? 0 : -pointerRef.current.y * 0.045) - laptop.rotation.x) * 0.025 }
        else { laptop.position.y = 0; laptop.rotation.y = openedRef.current ? -0.16 : -0.1; laptop.rotation.x = 0 }
        laptop.scale.setScalar(canvas.matches(':hover') ? 1.035 : 1)
        renderer.render(scene, camera); frame = requestAnimationFrame(animate)
      }
      frame = requestAnimationFrame(animate)
      cleanup = () => { cancelAnimationFrame(frame); observer.disconnect(); canvas.removeEventListener('pointermove', pointer); stage?.removeEventListener('pointerdown', orbitDown); stage?.removeEventListener('pointerleave', orbitLeave); window.removeEventListener('pointermove', orbitMove); window.removeEventListener('pointerup', orbitUp); window.removeEventListener('pointercancel', orbitUp); texture.dispose(); scene.traverse((object: any) => { object.geometry?.dispose(); if (Array.isArray(object.material)) object.material.forEach((material: any) => material.dispose()); else object.material?.dispose() }); renderer.dispose(); redrawScreenRef.current = null }
    }).catch(() => { if (!disposed) setSceneError(true) })
    return () => { disposed = true; cleanup() }
  }, [])

  useEffect(() => {
    // Repaint the canvas texture after state changes without rebuilding the scene.
    const canvas = canvasRef.current
    if (!canvas) return
    openedRef.current = opened
    redrawScreenRef.current?.(opened)
    if (!opened) { orbitControls.current.hoveredIndex = -1; orbitControls.current.momentum = 0 }
  }, [opened])

  return <section id="home" className={`laptop-landing${opened ? ' dashboard-open' : ''}`} aria-labelledby="laptop-landing-title">
    <div className="landing-intro" aria-hidden={!opened}><span className="landing-kicker"><i /> INTRODUCING</span><h1 id="laptop-landing-title">Boardly</h1><p className="landing-tagline">A clearer way to manage your boarding house.</p><p>Bring rooms, tenants, and rent together in one simple workspace.</p><div className="landing-intro-actions">{showSignup && <button className="landing-signup" type="button" tabIndex={opened ? 0 : -1} onClick={onSignUp}>Sign up <span aria-hidden="true">→</span></button>}<button className="landing-login" type="button" tabIndex={opened ? 0 : -1} onClick={onLogIn}>Log in <span aria-hidden="true">↗</span></button></div></div>
    <div ref={stageRef} className="laptop-stage">
      <div className="teal-halo" aria-hidden="true" />
      <div className="sparkle-field" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
      <span className="click-hint">{opened ? 'DASHBOARD PREVIEW' : 'CLICK THE LAPTOP'}</span>
      <svg className="orbit-ground" viewBox="0 0 1000 360" aria-hidden="true"><ellipse cx="500" cy="180" rx="440" ry="112" /></svg>
      <canvas ref={canvasRef} className="laptop-canvas" role="button" tabIndex={0} aria-label={opened ? 'Close the sample dashboard' : 'Open the sample dashboard'} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpened((value) => !value) } }} />
      {sceneError && <div className="scene-fallback"><strong>Boardly dashboard preview</strong><p>Open the sample dashboard below.</p></div>}
      <DashboardCards opened={opened} orbitControls={orbitControls} />
      <svg className="connector-lines" viewBox="0 0 1000 560" aria-hidden="true"><defs><marker id="intro-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#50d7c2" /></marker></defs><path className="intro-connector" d="M260 280 C210 280 165 280 100 280" markerEnd="url(#intro-arrow)" /></svg>
    </div>
  </section>
}
