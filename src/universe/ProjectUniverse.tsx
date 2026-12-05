import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Project } from '../config/site'
import ProjectDetail from './ProjectDetail'
import { getProjectIdentities } from './projectIdentity'
import { decideStageClick } from './stageClick'
import UniverseStage from './UniverseStage'

/** The address if it is a proper http(s) link, otherwise "" (so it can never open anything unsafe). */
function safeHttpUrl(value: string): string {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

/** How long the small "live version coming soon" message stays on screen. */
const NOTICE_MS = 3000

interface ProjectUniverseProps {
  /** The same published projects the fallback cards use. No second data source. */
  projects: Project[]
}

/**
 * The project explorer for wide screens with WebGL: a 3D stage of cards (decorative, hidden from
 * assistive tech), a strip of numbered buttons, and a bar with the selected project's details.
 * The strip and the bar are the accessible way in. Projects.tsx only shows this component when the
 * stage can run, and shows the plain card list otherwise, so projects never appear twice.
 */
export default function ProjectUniverse({ projects }: ProjectUniverseProps) {
  const [selected, setSelected] = useState<number | null>(null)
  const [focusIndex, setFocusIndex] = useState(0)
  const [touched, setTouched] = useState(false)
  const [notice, setNotice] = useState('')
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  // Click bookkeeping for the 3D stage (see stageClick.ts): when the selection was made, and when a live site was last opened.
  const selectedAt = useRef(0)
  const openedAt = useRef(-10000)
  const noticeTimer = useRef<number | undefined>(undefined)
  // Each project's 3D look, from its stable key. It does not depend on the list order.
  const identities = useMemo(() => getProjectIdentities(projects), [projects])
  const titles = useMemo(() => projects.map((project) => project.title), [projects])
  // Checked once here, so the click, the tooltip and the "coming soon" message all agree.
  const liveUrls = useMemo(() => projects.map((project) => safeHttpUrl(project.liveUrl)), [projects])
  const cards = useMemo(
    () =>
      projects.map((project, i) => ({
        title: project.title,
        // The kind is the project's own label. If it has none, the first tag stands in for it, so the
        // card always says what kind of work it is.
        kind: project.kind || project.tags[0] || '',
        hasLive: liveUrls[i] !== '',
        hasSource: safeHttpUrl(project.repoUrl) !== '',
      })),
    [projects, liveUrls],
  )

  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  const total = projects.length
  if (total === 0) return null

  // Stay safe if the list ever gets shorter than the stored numbers.
  const active = selected !== null && selected < total ? selected : null
  const tabStop = Math.min(focusIndex, total - 1)

  function select(index: number) {
    selectedAt.current = performance.now()
    setSelected(index)
    setFocusIndex(index)
    setTouched(true)
  }

  function showNotice(message: string) {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), NOTICE_MS)
  }

  function showOverview(moveFocus = true) {
    const previous = active
    setSelected(null)
    setTouched(true)
    // Put the keyboard focus back on the project that was open (not for clicks in the 3D stage).
    if (moveFocus && previous !== null) buttons.current[previous]?.focus()
  }

  // Clicks in the 3D stage. The rules live in stageClick.ts:
  //  - a first click, or a click on a different project, selects it (like the strip does);
  //  - clicking the selected project again opens its live version in a new tab;
  //  - if it has no live version, nothing opens and a small message says so;
  //  - a too-quick second click (a double-click) or a repeat right after opening is ignored.
  function onStageSelect(index: number) {
    const now = performance.now()
    const action = decideStageClick({
      selected: active,
      index,
      liveUrl: liveUrls[index],
      now,
      selectedAt: selectedAt.current,
      openedAt: openedAt.current,
    })
    if (action === 'select') {
      select(index)
    } else if (action === 'open') {
      openedAt.current = now
      window.open(liveUrls[index], '_blank', 'noopener,noreferrer')
    } else if (action === 'notice') {
      showNotice('Live version coming soon')
    }
  }

  function onStageOverview() {
    if (active !== null) showOverview(false)
  }

  function step(delta: number) {
    if (active !== null) select((active + delta + total) % total)
  }

  function onStripKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    let next: number
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        next = (tabStop + 1) % total
        break
      case 'ArrowUp':
      case 'ArrowLeft':
        next = (tabStop - 1 + total) % total
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = total - 1
        break
      default:
        return
    }
    e.preventDefault()
    setFocusIndex(next)
    buttons.current[next]?.focus()
  }

  function onRegionKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' && active !== null) {
      e.preventDefault()
      showOverview()
    }
  }

  // Read out by screen readers. The small "coming soon" message is announced too.
  const announcement = notice
    ? active !== null
      ? `${projects[active].title}: ${notice}`
      : notice
    : active !== null
      ? `Showing project ${active + 1} of ${total}: ${projects[active].title}`
      : touched
        ? 'Overview. No project selected.'
        : ''

  return (
    <div
      className="universe"
      role="region"
      aria-label="Interactive project explorer"
      aria-describedby="universe-help"
      onKeyDown={onRegionKeyDown}
    >
      {/*
        The 3D stage is decorative, so this text is how the explorer explains itself to a
        screen reader: what the numbered strip does, and where the real links are.
      */}
      <p id="universe-help" className="sr-only">
        Use the numbered buttons, or Previous and Next, to move between projects. Each project's
        live version and source code links are in the details below. In the 3D view, clicking a card
        selects it and clicking the selected card again opens its live version, if there is one.
      </p>
      {/* The 3D stage. Decorative, so hidden from assistive tech: the strip and the bar have all the content. */}
      <div className="universe__stage" aria-hidden="true">
        <div className="universe__grid" />
        <div className="universe__stars" />
        <UniverseStage
          identities={identities}
          cards={cards}
          selected={active}
          titles={titles}
          liveUrls={liveUrls}
          notice={notice}
          onSelect={onStageSelect}
          onOverview={onStageOverview}
        />
      </div>

      <div className="universe__bar">
        <ul className="universe__strip" role="list" aria-label="Projects" onKeyDown={onStripKeyDown}>
          {projects.map((project, i) => (
            <li key={`${i}-${project.title}`}>
              <button
                type="button"
                ref={(el) => {
                  buttons.current[i] = el
                }}
                className="universe__dot"
                aria-pressed={active === i}
                aria-label={`Project ${i + 1}: ${project.title}`}
                tabIndex={i === tabStop ? 0 : -1}
                onFocus={() => setFocusIndex(i)}
                onClick={() => (active === i ? showOverview() : select(i))}
              >
                {String(i + 1).padStart(2, '0')}
              </button>
            </li>
          ))}
        </ul>

        {active === null ? (
          <div className="universe__detail">
            <div className="universe__detail-body">
              <p className="universe__hint">
                Click a card, or choose a number, to see the project's details. Click the selected
                card again to open its live version.
              </p>
            </div>
          </div>
        ) : (
          <ProjectDetail
            project={projects[active]}
            index={active}
            total={total}
            onPrevious={() => step(-1)}
            onNext={() => step(1)}
            onBack={() => showOverview()}
          />
        )}
      </div>

      <p className="sr-only" role="status">
        {announcement}
      </p>
    </div>
  )
}
