const DEFAULT_INSTALL_URL = 'https://github.com/apps/capstone-tracker-dev/installations/new'

export function GitHubInstallGuide() {
  const installUrl =
    import.meta.env.VITE_GITHUB_APP_INSTALL_URL?.trim() || DEFAULT_INSTALL_URL

  return (
    <section className="panel panel-padded" aria-labelledby="gh-install-title">
      <div>
        <h2 id="gh-install-title" className="panel-title">
          How to install the GitHub App
        </h2>
      </div>
      <p className="panel-description">
        Before authorizing, make sure the Capstone Tracker GitHub App is installed on the
        account or organization that owns your repository.
      </p>
      <ol className="install-steps">
        <li>
          Open the GitHub App installation page using the button below and select the
          GitHub account or organization for your team.
        </li>
        <li>
          Choose <strong>Only select repositories</strong> and pick your capstone
          repository (or <strong>All repositories</strong>), then click{' '}
          <strong>Install</strong>.
        </li>
        <li>
          Return here, enter the exact <code>owner/repository</code> name, and click{' '}
          <strong>Authorize GitHub App</strong>.
        </li>
      </ol>
      <p className="field-helper">
        Permissions requested: read-only Contents, Pull requests, and Metadata. Organization
        repositories may require an org admin to approve the installation.
      </p>
      <div>
        <a
          href={installUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary"
        >
          Install GitHub App
        </a>
      </div>
    </section>
  )
}
