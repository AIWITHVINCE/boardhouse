import { useEffect } from 'react'

const REVEAL_SELECTOR = [
  'main > section',
  'main > .page-heading',
  '.panel',
  '.card',
  '[class*="-card"]',
  '.stat-card',
  '.finance-card',
  '.listing-card',
  '.property-card',
  '.room-card',
  '.settings-section',
  '.auth-card',
  '.pricing-card',
  'article',
].join(',')

export default function ScrollReveal() {
  useEffect(() => {
    const candidates = new Set<Element>()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let previousScrollY = window.scrollY
    let scrollDirection: 'down' | 'up' = 'down'
    const observer = reducedMotion.matches
      ? null
      : new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.toggle('scroll-reveal-from-top', scrollDirection === 'up')
            entry.target.classList.toggle('scroll-reveal-from-bottom', scrollDirection === 'down')
            entry.target.classList.add('is-scroll-revealed')
          } else {
            entry.target.classList.remove('is-scroll-revealed')
          }
        })
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' })

    const handleScroll = () => {
      const currentScrollY = window.scrollY
      if (currentScrollY !== previousScrollY) scrollDirection = currentScrollY > previousScrollY ? 'down' : 'up'
      previousScrollY = currentScrollY
    }

    const markCandidates = (root: ParentNode) => {
      const elements = root instanceof Element && root.matches(REVEAL_SELECTOR)
        ? [root, ...root.querySelectorAll(REVEAL_SELECTOR)]
        : [...root.querySelectorAll(REVEAL_SELECTOR)]

      elements.forEach((element) => {
        if (candidates.has(element)) return
        candidates.add(element)
        element.classList.add('scroll-reveal')
        if (observer) observer.observe(element)
        else element.classList.add('is-scroll-revealed')
      })
    }

    markCandidates(document)
    window.addEventListener('scroll', handleScroll, { passive: true })
    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node instanceof Element) markCandidates(node)
      }))
    })
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      mutations.disconnect()
      observer?.disconnect()
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  return null
}
