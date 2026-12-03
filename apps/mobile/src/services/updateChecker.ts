import { isUpdateAvailable } from '@kirafin/core';

export interface GitHubReleaseAsset {
  readonly name: string;
  readonly browser_download_url: string;
  readonly size?: number;
}

export interface GitHubReleaseApiPayload {
  readonly tag_name?: string;
  readonly name?: string;
  readonly body?: string;
  readonly html_url?: string;
  readonly draft?: boolean;
  readonly prerelease?: boolean;
  readonly assets?: readonly GitHubReleaseAsset[];
}

export interface UpdateReleaseInfo {
  readonly version: string;
  readonly tagName: string;
  readonly releaseNotes: string;
  readonly apkUrl: string;
  readonly apkName: string;
  readonly apkSizeBytes: number;
  readonly htmlUrl: string;
}

export function selectApkAsset(
  assets: readonly GitHubReleaseAsset[] | undefined,
): GitHubReleaseAsset | null {
  if (!assets || assets.length === 0) return null;
  const preferred = assets.find(
    (asset) => asset.name.toLowerCase().endsWith('.apk') && Boolean(asset.browser_download_url),
  );
  return preferred ?? null;
}

export function evaluateGitHubReleasePayload(params: {
  readonly payload: GitHubReleaseApiPayload;
  readonly currentVersion: string | null | undefined;
}): UpdateReleaseInfo | null {
  const { payload, currentVersion } = params;
  if (payload.draft || payload.prerelease || !payload.tag_name) {
    return null;
  }

  if (!isUpdateAvailable(currentVersion, payload.tag_name)) {
    return null;
  }

  const apkAsset = selectApkAsset(payload.assets);
  if (!apkAsset) {
    return null;
  }

  return {
    version: payload.tag_name.replace(/^v/i, ''),
    tagName: payload.tag_name,
    releaseNotes: (payload.body ?? '').trim(),
    apkUrl: apkAsset.browser_download_url,
    apkName: apkAsset.name,
    apkSizeBytes: apkAsset.size ?? 0,
    htmlUrl: payload.html_url ?? '',
  };
}

export async function fetchLatestGitHubRelease(params: {
  readonly owner: string;
  readonly repo: string;
  readonly currentVersion: string | null | undefined;
  readonly fetchImpl?: typeof fetch;
}): Promise<{
  readonly status: 'update' | 'up_to_date' | 'unavailable';
  readonly update: UpdateReleaseInfo | null;
}> {
  const fetchFn = params.fetchImpl ?? fetch;
  const endpoint = `https://api.github.com/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/releases/latest`;

  try {
    const response = await fetchFn(endpoint, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (response.status === 404) {
      return { status: 'up_to_date', update: null };
    }
    if (!response.ok) {
      return { status: 'unavailable', update: null };
    }
    const payload = (await response.json()) as GitHubReleaseApiPayload;
    const update = evaluateGitHubReleasePayload({
      payload,
      currentVersion: params.currentVersion,
    });
    return update ? { status: 'update', update } : { status: 'up_to_date', update: null };
  } catch {
    return { status: 'unavailable', update: null };
  }
}
