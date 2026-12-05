import type { Project } from '../config/site'

interface ProjectDetailProps {
  project: Project
  /** Zero-based position in the list, used only for the "02 / 05" counter. */
  index: number
  total: number
  onPrevious: () => void
  onNext: () => void
  onBack: () => void
}

/**
 * Everything a visitor can learn about one project. Real HTML, so it works without the 3D stage
 * (and it is the way in for keyboards and screen readers, since the stage itself is decorative).
 *
 * The Live and Source links sit directly after the title: they are the two things a visitor most
 * often wants, so they are never below a long description. They are separate links on purpose —
 * the card in the stage only opens the live site, never the repository.
 */
export default function ProjectDetail({
  project,
  index,
  total,
  onPrevious,
  onNext,
  onBack,
}: ProjectDetailProps) {
  const position = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`

  return (
    <div className="universe__detail">
      <div className="universe__detail-body">
        <div className="universe__headline">
          <p className="universe__kicker">
            <span>{position}</span>
            {project.kind && <span>{project.kind}</span>}
          </p>
          <h3 className="universe__title">{project.title}</h3>

          <ul className="universe__links" role="list" aria-label={`Links for ${project.title}`}>
            {project.liveUrl ? (
              <li>
                <a
                  className="universe__link"
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Live version of ${project.title} (opens in a new tab)`}
                >
                  Live version ↗
                </a>
              </li>
            ) : (
              <li>
                <span className="universe__link universe__link--pending">
                  Live version coming soon
                </span>
              </li>
            )}
            {project.repoUrl && (
              <li>
                <a
                  className="universe__link universe__link--quiet"
                  href={project.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Source code for ${project.title} (opens in a new tab)`}
                >
                  Source code ↗
                </a>
              </li>
            )}
          </ul>
        </div>

        {project.description && <p className="universe__desc">{project.description}</p>}

        {project.tags.length > 0 && (
          <ul className="universe__tags" role="list" aria-label="Tags">
            {project.tags.map((tag, i) => (
              <li key={`${i}-${tag}`}>{tag}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="universe__nav">
        {total > 1 && (
          <>
            <button type="button" className="btn btn--ghost" onClick={onPrevious}>
              <span aria-hidden="true">←</span>&nbsp;Previous
            </button>
            <button type="button" className="btn btn--ghost" onClick={onNext}>
              Next&nbsp;<span aria-hidden="true">→</span>
            </button>
          </>
        )}
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          Back to overview
        </button>
      </div>
    </div>
  )
}
