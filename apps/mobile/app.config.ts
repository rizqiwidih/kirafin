import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Kirafin',
  slug: 'kirafin',
  version: '0.0.1',
  scheme: process.env.EXPO_PUBLIC_APP_SCHEME ?? 'kirafin',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'app.kirafin.mobile',
    permissions: ['android.permission.NFC'],
    adaptiveIcon: {
      backgroundColor: '#0F1215',
    },
  },
  ios: {
    bundleIdentifier: 'app.kirafin.mobile',
    supportsTablet: true,
  },
  plugins: [
    'expo-router',
    'expo-notifications',
    [
      'expo-speech-recognition',
      {
        microphonePermission: 'Allow Kirafin to transcribe voice expenses on-device.',
        speechRecognitionPermission:
          'Allow Kirafin to convert spoken words into transaction drafts.',
      },
    ],
    [
      'expo-share-intent',
      {
        androidIntentFilters: ['image/*', '*/*'],
      },
    ],
    [
      'react-native-android-widget',
      {
        widgets: [
          {
            name: 'KirafinSafeToSpendWidget',
            label: 'Kirafin Safe-to-Spend',
            description: 'Masked or unmasked daily Safe-to-Spend with 1-tap Add, Voice, and Scan.',
            minWidth: '250dp',
            minHeight: '110dp',
            targetCellWidth: 4,
            targetCellHeight: 2,
            resizeMode: 'horizontal|vertical',
            updatePeriodMillis: 1800000,
          },
        ],
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
});
