import { useEffect } from 'react'

const MAX_TILT = 7
const TILT_SELECTOR = [
  '.landing-feature-card',
  '.pricing-plan',
  '.app-shell .stat-card',
  '.app-shell .panel',
  '.app-shell .room-card',
  '.app-shell .listing-card',
  '.app-shell .finance-card',
  '.app-shell .help-card',
  '.app-shell .property-overview-card',
  '.app-shell .listing-management-card',
  '.app-shell .profile-preview-card',
  '.app-shell .settings-preview-card',
  '.app-shell .connected-property-card',
  '.app-shell .owner-record-card',
  '.app-shell .owner-info-card',
  '.app-shell .request-card',
  '.app-shell .renter-tenancy-card',
].join(',')

function resetTilt(card: HTMLElement): void {
  card.style.setProperty('--tilt-x', '0deg')
  card.style.setProperty('--tilt-y', '0deg')
}

export default function TiltCards() {
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let activeCard: HTMLElement | null = null
    const markedCards = new Set<Element>()

    const markCards = (root: ParentNode) => {
      const cards = root instanceof Element && root.matches(TILT_SELECTOR)
        ? [root, ...root.querySelectorAll(TILT_SELECTOR)]
        : [...root.querySelectorAll(TILT_SELECTOR)]

      cards.forEach((card) => {
        if (markedCards.has(card)) return
        markedCards.add(card)
        card.classList.add('tilt-card')
      })
    }

    const resetActiveCard = () => {
      if (activeCard) resetTilt(activeCard)
      activeCard = null
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion.matches || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) {
        resetActiveCard()
        return
      }

      const target = event.target
      const card = target instanceof Element ? target.closest('.tilt-card') : null
      if (!(card instanceof HTMLElement)) {
        resetActiveCard()
        return
      }

      if (activeCard && activeCard !== card) resetTilt(activeCard)
      activeCard = card

      const bounds = card.getBoundingClientRect()
      const horizontal = (event.clientX - (bounds.left + bounds.width / 2)) / (bounds.width / 2)
      const vertical = (event.clientY - (bounds.top + bounds.height / 2)) / (bounds.height / 2)
      const clamp = (value: number) => Math.max(-1, Math.min(1, value))
      card.style.setProperty('--tilt-x', `${clamp(vertical) * -MAX_TILT}deg`)
      card.style.setProperty('--tilt-y', `${clamp(horizontal) * MAX_TILT}deg`)
    }

    document.addEventListener('pointermove', handlePointerMove)
    document.addEventListener('pointerleave', resetActiveCard)
    reducedMotion.addEventListener('change', resetActiveCard)
    markCards(document)
    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node instanceof Element) markCards(node)
      }))
    })
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      resetActiveCard()
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerleave', resetActiveCard)
      reducedMotion.removeEventListener('change', resetActiveCard)
      mutations.disconnect()
    }
  }, [])

  return null
}
