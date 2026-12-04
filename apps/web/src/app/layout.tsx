import type { Metadata } from 'next';
import { Instrument_Serif, Sora } from 'next/font/google';
import { WebAppShell } from '../components/WebAppShell';
import { assertWebEnvIfConfigured } from '../lib/env';
import './globals.css';

assertWebEnvIfConfigured();

const sora = Sora({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-sora',
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-instrument-serif',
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
    <html lang="en" data-theme="dark" className={`${sora.variable} ${instrumentSerif.variable}`}>
      <body>
        <WebAppShell>{children}</WebAppShell>
      </body>
    </html>
  );
}
