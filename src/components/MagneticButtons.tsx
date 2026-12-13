import { useEffect } from 'react'

const MAX_OFFSET = 8

function resetButton(button: HTMLElement): void {
  button.style.setProperty('--magnetic-x', '0px')
  button.style.setProperty('--magnetic-y', '0px')
}

export default function MagneticButtons() {
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let activeButton: HTMLElement | null = null

    const resetActiveButton = () => {
      if (activeButton) resetButton(activeButton)
      activeButton = null
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion.matches || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) {
        resetActiveButton()
        return
      }

      const target = event.target
      const button = target instanceof Element ? target.closest('button:not(:disabled)') : null
      if (!(button instanceof HTMLElement)) {
        resetActiveButton()
        return
      }

      if (activeButton && activeButton !== button) resetButton(activeButton)
      activeButton = button

      const bounds = button.getBoundingClientRect()
      const distanceX = (event.clientX - (bounds.left + bounds.width / 2)) / (bounds.width / 2)
      const distanceY = (event.clientY - (bounds.top + bounds.height / 2)) / (bounds.height / 2)
      button.style.setProperty('--magnetic-x', `${Math.max(-1, Math.min(1, distanceX)) * MAX_OFFSET}px`)
      button.style.setProperty('--magnetic-y', `${Math.max(-1, Math.min(1, distanceY)) * MAX_OFFSET}px`)
    }

    const handlePointerLeave = () => resetActiveButton()
    const handleMotionPreferenceChange = () => {
      if (reducedMotion.matches) resetActiveButton()
    }

    document.addEventListener('pointermove', handlePointerMove)
    document.addEventListener('pointerleave', handlePointerLeave)
    reducedMotion.addEventListener('change', handleMotionPreferenceChange)

    return () => {
      resetActiveButton()
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerleave', handlePointerLeave)
      reducedMotion.removeEventListener('change', handleMotionPreferenceChange)
    }
  }, [])

  return null
}
