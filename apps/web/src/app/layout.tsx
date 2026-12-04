import type { Metadata } from 'next';
import { Space_Grotesk } from 'next/font/google';
import { WebAppShell } from '../components/WebAppShell';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
});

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
    <html lang="en" data-theme="light" className={spaceGrotesk.variable}>
      <body>
        <WebAppShell>{children}</WebAppShell>
      </body>
    </html>
  );
}
