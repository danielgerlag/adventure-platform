# Release the npm packages

Wayfarer publishes two packages independently. Both builds read the version from the root `package.json`. A merge to `main` runs CI. Publication requires a separate action for each package.

| Package | What users get | Trigger | Workflow |
| --- | --- | --- | --- |
| `wayfarer-mcp` | CLI, plugins, server and embedded player | Run **Publish Wayfarer CLI** on `main` | `publish-mcp.yml` |
| `wayfarer-adventure-platform` | TypeScript engine, declarations, browser playground and guides | Publish a GitHub release | `publish.yml` |

To share a game, follow the [static publishing guide](publishing.md). No npm release is needed.

## Prepare a release

Check the current registry versions. A version can be published only once per package. If the chosen package needs a new version, update the manifest and lockfile on a branch. For a patch, run `npm version patch --no-git-tag-version`.

```sh
npm view wayfarer-mcp dist-tags
npm view wayfarer-adventure-platform dist-tags
npm ci
npx playwright install chromium
npm run check
npm run test:package
```

Review and merge the release changes. Check the version on the intended commit on `main` and wait for CI to pass. Keep the npm repository metadata aligned with `danielgerlag/adventure-platform` for provenance.

## Publish the CLI

Use GitHub Actions → **Publish Wayfarer CLI** → **Run workflow**. Select `main` and enter the exact stable version, without a leading `v`. The equivalent command from a clean, up-to-date checkout of `main` is below.

```sh
version=$(node -p "require('./package.json').version")
gh workflow run publish-mcp.yml --ref main -f version="$version"
```

The workflow checks the built name and version, tests the plugins and installer, packs the CLI and runs an installation dry run against that tarball. It publishes to `latest` through npm trusted publishing with OIDC. It uses no npm secret.

After publication, verify the version and provenance. Run the installer check outside the checkout.

```sh
npm view wayfarer-mcp@latest version dist.integrity dist.attestations
npx wayfarer-mcp@latest install claude-desktop --dry-run
```

Use an isolated profile for a real install and follow the [first-game tutorial](chat.md) through export.

## Publish the engine

Publish a GitHub release with a tag of `v` followed by the exact root version. The tagged commit must be an ancestor of `main`. Mark prerelease versions such as `v0.2.0-beta.1` as prereleases in GitHub. They publish to `next`. Stable releases publish to `latest`. Draft releases do not publish.

The engine workflow reuses `ci.yml` to validate the release tag, run the full suite and test the installed engine tarball. Verify the published version with `npm view wayfarer-adventure-platform@latest version dist.integrity dist.attestations`, substituting `@next` for a prerelease.

## Verify trust and troubleshoot

Both workflows use GitHub-hosted runners, Node.js 24 and the `npm` environment. Approve the deployment if the environment requires review. Each publishing job verifies the SHA-256 of its own tested artifact before publishing it with provenance and lifecycle scripts disabled.

- **OIDC failure.** Check the [trusted publisher](https://docs.npmjs.com/trusted-publishers/) for the affected npm package. The repository must be `danielgerlag/adventure-platform`, the workflow filename must match the table above, the environment must be `npm` and direct publication must be enabled. The engine workflow also supports an optional `NPM_TOKEN` secret. The CLI workflow uses OIDC exclusively.
- **Version mismatch.** Check the workflow input or release tag against the manifest at the commit GitHub built. If the version is already public, verify the registry contents before preparing another version.
- **Failed verification.** Inspect the failing job before retrying. CI retains browser failure reports for seven days. Fix the cause and rerun checks on the corrected commit.
