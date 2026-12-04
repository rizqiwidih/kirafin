export default function DeleteAccountPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Delete your account</h1>

      <section className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold">Delete in the app</h2>
        <ol className="list-decimal pl-5 text-sm text-[var(--text-secondary)]">
          <li>Open Settings.</li>
          <li>Choose Delete account.</li>
          <li>Type the workspace name to confirm, then confirm the deletion.</li>
        </ol>
        <p className="text-sm text-[var(--text-secondary)]">
          Deletion is immediate. Your auth user is removed, this device signs out, and local
          workspace data is wiped.
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold">What happens to shared workspaces</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          A shared workspace keeps its ledger. Ownership transfers to the earliest remaining member.
          A workspace with no other member is soft-deleted. Transaction authors that belonged to the
          deleted account show as a deleted user.
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold">Request help</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          If you cannot sign in, email support@kirafin.app with the account email and workspace
          name.
        </p>
      </section>
    </main>
  );
}
