/* Shared developer attribution and subtle app footer */

export const DEVELOPER = {
  name: 'Dave Tagadiad',
  githubHandle: '@theyhatedxve',
  githubUrl: 'https://github.com/theyhatedxve',
}

export function AppFooter() {
  return (
    <footer className="app-footer">
      <span>
        Capstone Tracker · Built by <strong>{DEVELOPER.name}</strong>
      </span>
      <a
        href={DEVELOPER.githubUrl}
        className="link-button"
        target="_blank"
        rel="noopener noreferrer"
      >
        GitHub ({DEVELOPER.githubHandle})
      </a>
    </footer>
  )
}
