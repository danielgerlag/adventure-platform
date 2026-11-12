import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMap, isSeq } from 'yaml';
import manifest from '../package.json';
import { parseYaml } from '../src/content.js';
import { releaseTag } from '../scripts/release-tag.mjs';

describe('npm release gate', () => {
  it('keeps the bootstrap token on the publish step and retains OIDC', () => {
    const path = '.github/workflows/publish.yml';
    const workflow = parseYaml(readFileSync(path, 'utf8'), path);
    const steps = workflow.getIn(['jobs', 'publish', 'steps'], true);
    if (!isSeq(steps)) throw new Error('Missing publishing steps');
    const publish = steps.items.find(step => isMap(step) && step.get('name') === 'Publish the verified tarball');
    if (!isMap(publish)) throw new Error('Missing publish step');
    expect(publish.getIn(['env', 'NODE_AUTH_TOKEN'])).toBe('${{ secrets.NPM_TOKEN }}');
    expect(publish.get('run')).toContain('npm publish ./artifacts/package.tgz --ignore-scripts --provenance');
    expect(workflow.getIn(['jobs', 'publish', 'permissions', 'id-token'])).toBe('write');
    expect(workflow.getIn(['jobs', 'publish', 'environment'])).toBe('npm');
    expect(workflow.getIn(['env', 'NODE_AUTH_TOKEN'])).toBeUndefined();
    expect(workflow.getIn(['jobs', 'publish', 'env', 'NODE_AUTH_TOKEN'])).toBeUndefined();
    expect(workflow.getIn(['jobs', 'verify', 'secrets'])).toBeUndefined();
    for (const step of steps.items) {
      if (!isMap(step)) throw new Error('Invalid publishing step');
      if (step !== publish) expect(step.getIn(['env', 'NODE_AUTH_TOKEN'])).toBeUndefined();
    }
    expect(readFileSync('.github/workflows/ci.yml', 'utf8')).not.toContain('secrets.NPM_TOKEN');
  });

  it('publishes matching stable releases to latest', () => {
    expect(releaseTag('0.1.0', { tag_name: 'v0.1.0', prerelease: false, draft: false })).toBe('latest');
  });

  it('publishes matching prereleases to next', () => {
    expect(releaseTag('0.2.0-beta.1', { tag_name: 'v0.2.0-beta.1', prerelease: true, draft: false })).toBe('next');
  });

  it('does not mistake build metadata for a prerelease', () => {
    expect(releaseTag('1.0.0+build-id', { tag_name: 'v1.0.0+build-id', prerelease: false, draft: false })).toBe('latest');
  });

  it.each(['v0.2.0', '0.1.0', 'main'])('rejects a mismatched release tag %s', tag_name => {
    expect(() => releaseTag('0.1.0', { tag_name, prerelease: false, draft: false })).toThrow('Release tag must match');
  });

  it.each([
    { version: '0.1.0', prerelease: true },
    { version: '0.2.0-beta.1', prerelease: false },
  ])('rejects inconsistent prerelease metadata for $version', ({ version, prerelease }) => {
    expect(() => releaseTag(version, { tag_name: `v${version}`, prerelease, draft: false })).toThrow('prerelease status must match');
  });

  it('rejects draft releases', () => {
    expect(() => releaseTag('0.1.0', { tag_name: 'v0.1.0', prerelease: false, draft: true })).toThrow('Draft releases');
  });

  it('writes the workflow output only for a published release event', () => {
    const root = mkdtempSync(join(tmpdir(), 'wayfarer-release-'));
    try {
      const event = join(root, 'event.json');
      const output = join(root, 'output');
      const prerelease = manifest.version.replace(/\+.*/, '').includes('-');
      writeFileSync(event, JSON.stringify({
        action: 'published',
        release: { tag_name: `v${manifest.version}`, prerelease, draft: false },
      }));
      const env = { ...process.env, GITHUB_EVENT_NAME: 'release', GITHUB_EVENT_PATH: event, GITHUB_OUTPUT: output };
      execFileSync(process.execPath, ['scripts/release-tag.mjs'], { env, stdio: 'pipe' });
      expect(readFileSync(output, 'utf8')).toBe(`npm-tag=${prerelease ? 'next' : 'latest'}\n`);
      expect(() => execFileSync(process.execPath, ['scripts/release-tag.mjs'], {
        env: { ...env, GITHUB_EVENT_NAME: 'pull_request' }, stdio: 'pipe',
      })).toThrow('Publishing requires a GitHub release event');
      expect(readFileSync(output, 'utf8')).toBe(`npm-tag=${prerelease ? 'next' : 'latest'}\n`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
