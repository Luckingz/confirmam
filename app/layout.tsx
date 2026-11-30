import type { Metadata } from 'next';
import { Familjen_Grotesk, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const familjen = Familjen_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-familjen',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
});

export const metadata: Metadata = {
  title: 'ConfirmAm — Payment-Truth Desk',
  description: 'Instant receipt verification, duplicate detection, and verifiable payment links for informal commerce.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${familjen.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
