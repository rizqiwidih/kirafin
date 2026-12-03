import { describe, expect, it } from 'vitest';
import {
  evaluateGitHubReleasePayload,
  fetchLatestGitHubRelease,
  selectApkAsset,
} from '../src/services/updateChecker';

describe('GitHub Releases APK update checker', () => {
  it('selects .apk release asset and validates semver upgrade', () => {
    const asset = selectApkAsset([
      {
        name: 'kirafin-v1.1.0-release.apk.sha256',
        browser_download_url: 'https://example.com/sha',
      },
      {
        name: 'kirafin-v1.1.0-release.apk',
        browser_download_url: 'https://example.com/app.apk',
        size: 42_000_000,
      },
    ]);
    expect(asset?.name).toBe('kirafin-v1.1.0-release.apk');

    const update = evaluateGitHubReleasePayload({
      currentVersion: '1.0.0',
      payload: {
        tag_name: 'v1.1.0',
        body: 'Perbaikan pembacaan NFC dan performa beranda.',
        html_url: 'https://github.com/rizqiwidih/kirafin/releases/tag/v1.1.0',
        assets: [
          {
            name: 'kirafin-v1.1.0-release.apk',
            browser_download_url: 'https://example.com/app.apk',
            size: 42_000_000,
          },
        ],
      },
    });
    expect(update?.version).toBe('1.1.0');
    expect(update?.apkUrl).toBe('https://example.com/app.apk');
  });

  it('ignores prereleases, drafts, missing APK assets, or equal versions', () => {
    expect(
      evaluateGitHubReleasePayload({
        currentVersion: '1.0.0',
        payload: {
          tag_name: 'v1.0.0',
          assets: [{ name: 'app.apk', browser_download_url: 'https://example.com/app.apk' }],
        },
      }),
    ).toBeNull();

    expect(
      evaluateGitHubReleasePayload({
        currentVersion: '1.0.0',
        payload: {
          tag_name: 'v1.2.0',
          prerelease: true,
          assets: [{ name: 'app.apk', browser_download_url: 'https://example.com/app.apk' }],
        },
      }),
    ).toBeNull();

    expect(
      evaluateGitHubReleasePayload({
        currentVersion: '1.0.0',
        payload: {
          tag_name: 'v1.2.0',
          assets: [{ name: 'notes.txt', browser_download_url: 'https://example.com/notes.txt' }],
        },
      }),
    ).toBeNull();
  });

  it('fails silently on offline fetch errors and treats 404 as up_to_date', async () => {
    const notFoundResult = await fetchLatestGitHubRelease({
      owner: 'rizqiwidih',
      repo: 'kirafin',
      currentVersion: '1.0.0',
      fetchImpl: async () => new Response(null, { status: 404 }),
    });
    expect(notFoundResult).toEqual({ status: 'up_to_date', update: null });

    const offlineResult = await fetchLatestGitHubRelease({
      owner: 'rizqiwidih',
      repo: 'kirafin',
      currentVersion: '1.0.0',
      fetchImpl: async () => {
        throw new Error('Network request failed');
      },
    });
    expect(offlineResult).toEqual({ status: 'unavailable', update: null });
  });
});
