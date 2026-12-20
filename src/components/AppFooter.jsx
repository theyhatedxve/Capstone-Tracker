/* Shared developer attribution footer and Account About section */

const DEVELOPER = {
  name: 'Dave Tagadiad',
  githubHandle: '@theyhatedxve',
  githubUrl: 'https://github.com/theyhatedxve',
}

const CURRENT_YEAR = new Date().getFullYear()

export function AppFooter() {
  return (
    <footer className="app-footer" aria-label="Application footer">
      <div className="app-footer-group">
        <strong>Capstone Tracker</strong>
        <span className="app-footer-sep" aria-hidden="true">·</span>
        <span>Tasks, reviews &amp; verified GitHub activity</span>
      </div>
      <div className="app-footer-group">
        <span className="tabular-nums">© {CURRENT_YEAR}</span>
        <span>
          Developed by <strong>{DEVELOPER.name}</strong>
        </span>
        <span className="app-footer-sep" aria-hidden="true">·</span>
        <a
          href={DEVELOPER.githubUrl}
          className="link-button"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub ({DEVELOPER.githubHandle})
        </a>
      </div>
    </footer>
  )
}

export function AboutSection() {
  return (
    <section className="panel panel-padded" aria-label="About Capstone Tracker">
      <h2 className="panel-title">About</h2>
      <p className="panel-description">
        Capstone Tracker is a private workspace for student capstone teams to coordinate
        tasks, progress updates, and verified GitHub activity.
      </p>
      <div className="about-developer-row">
        <p className="field-helper">
          Developed by <strong>{DEVELOPER.name}</strong>
        </p>
        <a
          href={DEVELOPER.githubUrl}
          className="btn btn-secondary"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub ({DEVELOPER.githubHandle})
        </a>
      </div>
    </section>
  )
}
