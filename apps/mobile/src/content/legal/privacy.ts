export const privacyDoc = {
  title: 'Privacy policy',
  lastUpdated: '2026-12-04',
  body: [
    'Kirafin stores your ledger on this device first. When you sign in, your workspace data syncs to your own Supabase project so your devices stay in step.',
    'We do not sell data, run advertising, or share ledger contents with third parties.',
    'The Kira AI assistant uses the provider and API key configured by the workspace owner. Prompts are redacted before they leave the device where the configured provider supports it.',
    'Card photos and logos never leave this device. They are stored in local application storage only.',
    'Deleting your account removes your auth user, signs out this device, and wipes local workspace data. Shared ledger history stays with the workspace, with the author shown as a deleted user.',
    'Security questions or deletion requests can be sent to support@kirafin.app.',
  ],
} as const;
