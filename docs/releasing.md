# Publish the platform to npm

This guide is for repository maintainers. To deploy an authored game as a website, use the [static publishing guide](publishing.md).

`.github/workflows/ci.yml` checks pull requests and pushes to `main`. `.github/workflows/publish.yml` runs when a GitHub release is published. It reuses CI, then publishes the verified tarball without rebuilding or running package lifecycle scripts.

## Prepare the first release

Confirm the package name and your right to publish it on npm. The current name is `wayfarer-adventure-platform`. The project uses the MIT License. The npm package includes `LICENSE` and the bundled dependency notices.

Keep `repository.url` in `package.json` aligned with the GitHub repository. Provenance requires a public repository and public package. This project uses `danielgerlag/adventure-platform`.

Commit the workflows and package changes to `main`. Protect `main` and release tags in GitHub. Create a GitHub environment named `npm` and configure required reviewers and permitted release tags. Naming the environment in YAML does not add approval rules by itself.

## Publish the first version from CI

Create a short-lived [granular npm access token](https://docs.npmjs.com/creating-and-viewing-access-tokens/) with **Read and write (publish and stage)** package permission. Enable **Bypass two-factor authentication** for noninteractive publishing. A stage-only or read-only token cannot publish this package.

Grant access to the package or its scope where possible. For a new unscoped package that cannot yet be selected, use **All Packages** temporarily. This grants broader access, so use the shortest practical expiry and revoke the token after bootstrap. Organization-management permissions alone do not grant package-publishing rights.

In the GitHub repository, open **Settings > Environments > npm** and add an environment secret named **NPM_TOKEN**. A repository Actions secret with the same name also works, but the environment secret keeps access tied to the publishing environment. Paste the token into GitHub's secret field, not a workflow file, issue, or chat.

Publish a GitHub release tagged with the current package version, such as `v0.1.0`. CI runs the normal validation, package checks, and environment approvals. Only the final publish step receives the token through `NODE_AUTH_TOKEN`; verification jobs and dependency installation do not receive it. Provenance remains enabled.

The secret is optional. npm can use it for the initial publication before a trusted publisher exists. Without it, the same workflow uses OIDC and requires the trusted-publisher setup below.

### Publish locally instead

If you prefer an authenticated maintainer machine for bootstrap, run:

```sh
npm ci
npx playwright install chromium
npm run check
npm run test:package
npm login
npm publish ./artifacts/package.tgz --ignore-scripts --access public
```

The final command publishes publicly and may require two-factor authentication. The repository does not contain npm credentials.

## Configure trusted publishing

After the package exists, open its settings on npmjs.com and add a GitHub Actions trusted publisher with these values:

- Organization or user: `danielgerlag`
- Repository: `adventure-platform`
- Workflow filename: `publish.yml`
- Environment name: `npm`

Enable the trusted publisher's permission for direct `npm publish`. A stage-only publisher cannot run this workflow.

Remove the `NPM_TOKEN` secret from the GitHub environment and from repository secrets if it was added there. Revoke the temporary token on npm. Subsequent CI publications use OIDC without a stored npm token.

The workflow uses GitHub-hosted runners and Node.js 24. npm trusted publishing requires npm 11.5.1 or later and Node.js 22.14 or later. npm's current setup rules require the first successful trusted publication within two days of creating the publisher configuration.

See npm's [trusted publishing documentation](https://docs.npmjs.com/trusted-publishers/) for setup details and changes to these requirements.

## Publish a subsequent version

Update the version and lockfile without creating a local tag:

```sh
npm version patch --no-git-tag-version
npm run check
npm run test:package
```

Review and merge the version change into `main`. Publish a GitHub release with the tag `v` followed by the exact `package.json` version. For example, version `0.1.1` requires tag `v0.1.1`. The tagged commit must be an ancestor of `main`.

For a prerelease such as `0.2.0-beta.1`, use tag `v0.2.0-beta.1` and mark the GitHub release as a prerelease. Stable releases publish to npm's `latest` tag; prereleases publish to `next`. Draft releases do not publish.

Approve the `npm` environment deployment if approval is configured. The publishing job downloads the artifact produced by that release's verification job, checks its SHA-256, and publishes with provenance. Only the publishing job has OIDC permission. It does not check out code, install dependencies, or run package scripts.

## Handle a failed release

For a validation failure, fix the problem and rerun verification before publishing. CI retains browser failure reports for seven days.

For a token-authentication failure, check the `NPM_TOKEN` secret name, expiration, package permissions, and permission to bypass publishing 2FA. For an OIDC failure, check the npm publisher's repository, workflow filename, environment, expiry, and direct-publish permission. These fields must match exactly.

npm versions are immutable. Do not reuse the version published during bootstrap. If publication already succeeded, rerunning the publish job fails instead of replacing that version. Publish a new version for changed content.

Creating the temporary token, adding the secret, and configuring the trusted publisher are maintainer actions. Adding these workflow files does not configure npm or publish a package.

## Publish the Wayfarer CLI separately

The CLI package is `wayfarer-mcp`. Its version comes from the root manifest. The manual **Publish Wayfarer CLI** workflow uses GitHub Actions OIDC in the `npm` environment, with no npm secret. Engine releases still use `publish.yml` and their own npm configuration.

### One-time setup for the CLI

[npm requires an existing package](https://docs.npmjs.com/cli/v12/commands/npm-trust/#prerequisites) before a maintainer can grant trust. To reserve the stable version for the first trusted release, publish a release candidate once from a clean disposable checkout with Node 24 and npm 11.15 or newer. Use a maintainer account with two-factor authentication enabled. Skip the prerelease if the package already exists.

```sh
npm version 0.1.0-rc.0 --no-git-tag-version
npm ci
npm run build:plugins
node mcp/plugins/check.mjs
node --test mcp/plugins/install.test.mjs
npm pack ./build --ignore-scripts
npm login
npm whoami
npm publish ./wayfarer-mcp-0.1.0-rc.0.tgz --tag next --access public --ignore-scripts
```

Keep the temporary version change out of Git. From a signed-in maintainer terminal, grant only direct publication to the CLI workflow and confirm the settings.

```sh
npm trust github wayfarer-mcp --repo danielgerlag/adventure-platform --file publish-mcp.yml --env npm --allow-publish
npm trust list wayfarer-mcp
```

If the first publish succeeded but authorization failed, retry only the trust step. A new trusted publisher must complete its first successful publication within two days. The repository, workflow filename and environment must match exactly.

### Stable CLI releases

After CI passes on main, run the workflow with the exact stable version on main. This example publishes 0.1.0.

```sh
gh workflow run publish-mcp.yml --ref main -f version=0.1.0
```

Check `npm view wayfarer-mcp version dist.integrity dist.attestations`, then run `npx wayfarer-mcp install claude-desktop --dry-run` from outside the checkout.
