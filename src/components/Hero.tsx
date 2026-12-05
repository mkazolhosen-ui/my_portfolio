import { useEffect, useRef, useState } from 'react'
import { useSiteContent } from '../content/contentContext'
import useHeroIntro from '../hooks/useHeroIntro'

export default function Hero() {
  const { content } = useSiteContent()
  const ref = useRef<HTMLElement>(null)
  const [typedFocus, setTypedFocus] = useState('')
  useHeroIntro(ref)

  useEffect(() => {
    const focusLines = [
      'CYBERSECURITY  /  SOFTWARE  /  CREATIVE TECH',
      'BUILDING SECURE, IMMERSIVE WEB EXPERIENCES',
      'LEARNING  /  BUILDING  /  EXPLORING',
    ]
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTypedFocus(focusLines[0])
      return
    }

    let lineIndex = 0
    let charIndex = 0
    let deleting = false
    let timer = 0

    const tick = () => {
      const line = focusLines[lineIndex]
      charIndex += deleting ? -1 : 1
      setTypedFocus(line.slice(0, charIndex))

      if (!deleting && charIndex === line.length) {
        deleting = true
        timer = window.setTimeout(tick, 1800)
        return
      }

      if (deleting && charIndex === 0) {
        deleting = false
        lineIndex = (lineIndex + 1) % focusLines.length
        timer = window.setTimeout(tick, 350)
        return
      }

      timer = window.setTimeout(tick, deleting ? 28 : 52)
    }

    timer = window.setTimeout(tick, 450)

    return () => window.clearTimeout(timer)
  }, [])

  return (
    <section ref={ref} id="top" className="hero" aria-labelledby="hero-title">
      <div className="container hero__content">
        <p className="eyebrow">{content.eyebrow}</p>

        <h1 id="hero-title" className="hero__title">
          {content.heroName.map((word, i) => (
            <span key={`${i}-${word}`} className="hero__word">
              {word}
            </span>
          ))}
        </h1>

        <p className="hero__tagline">“{content.tagline}”</p>
        <p className="hero__typewriter" aria-label="Cybersecurity, software, creative technology">
          <span aria-hidden="true">{typedFocus}</span>
        </p>

        <p className="hero__intro">{content.intro}</p>

        <div className="hero__actions">
          <a className="btn btn--primary" href="#projects">
            View Projects
          </a>
          <a className="btn btn--ghost" href="#contact">
            Get in Touch
          </a>
        </div>
      </div>

      <a className="hero__scroll" href="#about">
        <span className="sr-only">Scroll to About section</span>
        <span className="hero__scroll-line" aria-hidden="true" />
      </a>
    </section>
  )
}
