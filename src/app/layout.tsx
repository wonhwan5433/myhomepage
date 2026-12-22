/* GADOORY Turnkey Store Engine | License Serial: GDR-WM-A11-B571BDC016CB | Unauthorized redistribution prohibited */
import type { Metadata } from 'next';
import './globals.css';
import { getStoreConfig } from '@/lib/data-engine';

export async function generateMetadata(): Promise<Metadata> {
  const config = await getStoreConfig();
  return {
    title: `${config.brand.name} | ${config.brand.slogan}`,
    description: config.brand.heroSubtitle,
    other: {
      'gadoory-license': 'GDR-WM-A11-B571BDC016CB',
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body
        className="min-h-screen bg-white text-slate-900 antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
