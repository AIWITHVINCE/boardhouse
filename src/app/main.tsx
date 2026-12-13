import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/index.css'
import '../styles/MagneticButtons.css'
import '../styles/ScrollReveal.css'
import App from './App.tsx'
import MagneticButtons from '../components/MagneticButtons'
import ScrollReveal from '../components/ScrollReveal'
import TiltCards from '../components/TiltCards'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MagneticButtons />
    <ScrollReveal />
    <TiltCards />
    <App />
  </StrictMode>,
)
