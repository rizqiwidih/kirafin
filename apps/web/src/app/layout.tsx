import type { Metadata } from 'next';
import { WebAppShell } from '../components/WebAppShell';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kirafin',
  description: 'Personal, couple, and family finance manager.',
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <WebAppShell>{children}</WebAppShell>
      </body>
    </html>
  );
}
