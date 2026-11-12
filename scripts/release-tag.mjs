import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @param {string} version
 * @param {{ tag_name: string, prerelease: boolean, draft: boolean }} release
 */
export function releaseTag(version, release) {
  assert.equal(release.draft, false, 'Draft releases cannot publish.');
  assert.equal(release.tag_name, `v${version}`, 'Release tag must match v<package.json version>.');
  const prerelease = version.replace(/\+.*/, '').includes('-');
  assert.equal(release.prerelease, prerelease, 'GitHub prerelease status must match the package version.');
  return prerelease ? 'next' : 'latest';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  assert.equal(process.env.GITHUB_EVENT_NAME, 'release', 'Publishing requires a GitHub release event.');
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const outputPath = process.env.GITHUB_OUTPUT;
  assert.ok(eventPath && outputPath, 'GitHub event and output paths are required.');
  const event = JSON.parse(readFileSync(eventPath, 'utf8'));
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(event.action, 'published', 'Only published releases can publish to npm.');
  assert.ok(event.release, 'Release metadata is required.');
  assert.notEqual(manifest.private, true, 'The npm package must not be private.');
  const tag = releaseTag(manifest.version, event.release);
  appendFileSync(outputPath, `npm-tag=${tag}\n`);
  process.stdout.write(`${manifest.name}@${manifest.version} will use the ${tag} npm tag.\n`);
}
