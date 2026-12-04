import Link from 'next/link';

export default function InstallPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Install Kirafin</h1>

      <section className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold">Android app</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Get the APK from the GitHub Actions artifact of the latest release, or install the PWA
          below. The APK is the only build path for the Android package.
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold">Progressive web app</h2>
        <ol className="list-decimal pl-5 text-sm text-[var(--text-secondary)]">
          <li>Open this site in Chrome or Safari.</li>
          <li>Choose Install app or Add to Home Screen in the browser menu.</li>
          <li>Launch Kirafin from the home screen. Data stays available offline.</li>
        </ol>
      </section>

      <p className="text-sm text-[var(--text-secondary)]">
        Need to remove your account? Read the{' '}
        <Link href="/delete-account" className="font-semibold underline">
          deletion steps
        </Link>
        .
      </p>
    </main>
  );
}
