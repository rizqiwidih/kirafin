export interface ParsedSemver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: string | null;
}

const SEMVER_REGEX = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

export function parseSemver(raw: string): ParsedSemver | null {
  const trimmed = raw.trim();
  const match = SEMVER_REGEX.exec(trimmed);
  if (!match) return null;
  return {
    major: Number.parseInt(match[1] ?? '0', 10),
    minor: Number.parseInt(match[2] ?? '0', 10),
    patch: Number.parseInt(match[3] ?? '0', 10),
    prerelease: match[4] ?? null,
  };
}

export function compareSemver(currentRaw: string, latestRaw: string): -1 | 0 | 1 {
  const a = parseSemver(currentRaw);
  const b = parseSemver(latestRaw);
  if (!a || !b) {
    return 0;
  }

  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;

  if (a.prerelease === b.prerelease) return 0;
  if (a.prerelease === null) return 1;
  if (b.prerelease === null) return -1;
  return a.prerelease.localeCompare(b.prerelease) < 0 ? -1 : 1;
}

export function isUpdateAvailable(
  currentVersion: string | null | undefined,
  latestTagName: string | null | undefined,
): boolean {
  if (!currentVersion || !latestTagName) return false;
  const parsedCurrent = parseSemver(currentVersion);
  const parsedLatest = parseSemver(latestTagName);
  if (!parsedCurrent || !parsedLatest) return false;
  return compareSemver(currentVersion, latestTagName) < 0;
}
