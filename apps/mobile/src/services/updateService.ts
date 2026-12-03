import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { fetchLatestGitHubRelease, type UpdateReleaseInfo } from './updateChecker';

export type { UpdateReleaseInfo } from './updateChecker';

export function getInstalledAppVersion(): string {
  return Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';
}

export function getGitHubReleaseConfig(): {
  readonly owner: string;
  readonly repo: string;
} {
  return {
    owner: process.env.EXPO_PUBLIC_GITHUB_OWNER?.trim() || 'rizqiwidih',
    repo: process.env.EXPO_PUBLIC_GITHUB_REPO?.trim() || 'kirafin',
  };
}

export async function checkForAppUpdate(): Promise<{
  readonly status: 'update' | 'up_to_date' | 'unavailable';
  readonly update: UpdateReleaseInfo | null;
}> {
  if (Platform.OS !== 'android') {
    return { status: 'up_to_date', update: null };
  }
  const { owner, repo } = getGitHubReleaseConfig();
  return fetchLatestGitHubRelease({
    owner,
    repo,
    currentVersion: getInstalledAppVersion(),
  });
}

export async function downloadAndInstallApk(params: {
  readonly release: UpdateReleaseInfo;
  readonly onProgress: (percent: number) => void;
}): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('In-app APK installation is supported on Android only.');
  }

  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    throw new Error('Local cache directory is unavailable.');
  }

  const safeName = params.release.apkName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const destinationUri = `${cacheDir}${safeName}`;

  const downloadResumable = FileSystem.createDownloadResumable(
    params.release.apkUrl,
    destinationUri,
    {},
    (progress) => {
      if (progress.totalBytesExpectedToWrite > 0) {
        const pct = Math.min(
          100,
          Math.max(
            0,
            Math.round((progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100),
          ),
        );
        params.onProgress(pct);
      }
    },
  );

  const result = await downloadResumable.downloadAsync();
  if (!result?.uri) {
    throw new Error('APK download did not return a local file URI.');
  }

  params.onProgress(100);
  const contentUri = await FileSystem.getContentUriAsync(result.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: 1,
    type: 'application/vnd.android.package-archive',
  });
}
