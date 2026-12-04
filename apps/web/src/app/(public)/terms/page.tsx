export default function TermsPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Terms of use</h1>
      <p className="text-xs text-[var(--text-muted)]">Last updated 2026-12-04</p>

      <section className="flex flex-col gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 text-sm text-[var(--text-secondary)]">
        <p>
          Kirafin is a personal finance tracker. It does not provide financial, tax, or investment
          advice.
        </p>
        <p>
          You are responsible for the accuracy of the transactions and balances you record, and for
          keeping your account credentials and device lock secure.
        </p>
        <p>
          The app is provided as is, without warranty of uninterrupted or error free operation.
          Export a backup before major changes.
        </p>
        <p>
          Workspace owners are responsible for who they invite and for the shared data in their
          workspace.
        </p>
        <p>
          These terms may change with a new release. Continued use after an update means you accept
          the current terms.
        </p>
      </section>
    </main>
  );
}
