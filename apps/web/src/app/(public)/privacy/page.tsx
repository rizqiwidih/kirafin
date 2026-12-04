export default function PrivacyPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Privacy policy</h1>
      <p className="text-xs text-[var(--text-muted)]">Last updated 2026-12-04</p>

      <section className="flex flex-col gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 text-sm text-[var(--text-secondary)]">
        <p>
          Kirafin stores your ledger on this device first. When you sign in, workspace data syncs to
          your own Supabase project so your devices stay in step.
        </p>
        <p>We do not sell data, run advertising, or share ledger contents with third parties.</p>
        <p>
          The Kira AI assistant uses the provider and API key configured by the workspace owner.
          Prompts are redacted before they leave the device.
        </p>
        <p>
          Card photos and logos never leave this device. They are stored in local application
          storage only.
        </p>
        <p>
          Deleting your account removes your auth user, signs out this device, and wipes local
          workspace data. Shared ledger history stays with the workspace, with the author shown as a
          deleted user.
        </p>
        <p>Questions or deletion requests: support@kirafin.app.</p>
      </section>
    </main>
  );
}
