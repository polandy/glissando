# Release app

Pull requests opened with `GITHUB_TOKEN` trigger no workflows, so a release-please PR would get
no CI and need a manual close/reopen. The `release-please` workflow therefore opens it with a
GitHub App installation token (`actions/create-github-app-token`).

## Setup (owner, once)

1. Create a GitHub App (Settings → Developer settings → GitHub Apps) with no webhook and the
   repository permissions **Contents: read and write** and **Pull requests: read and write**,
   nothing else.
2. Install it on this repository only.
3. Generate a private key and add the repository secrets `RELEASE_APP_ID` (the App ID) and
   `RELEASE_APP_PRIVATE_KEY` (the full PEM).

The token is requested with exactly those two permissions. While either secret is missing, the
workflow falls back to `GITHUB_TOKEN`: it keeps working, but the release PR needs a manual
close/reopen to start CI.
