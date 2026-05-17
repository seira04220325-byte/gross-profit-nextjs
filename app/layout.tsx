import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '半期粗利計算ツール',
  description: '半期ごとの粗利・残業・達成度を管理するツール',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-slate-950 text-slate-50 antialiased relative overflow-x-hidden font-sans">
        <div className="pointer-events-none fixed inset-0 -z-10">
          <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-indigo-500/35 blur-[140px] animate-blob" />
          <div className="absolute top-1/3 -right-40 h-[560px] w-[560px] rounded-full bg-fuchsia-500/25 blur-[150px] animate-blob animation-delay-2000" />
          <div className="absolute bottom-0 left-1/4 h-[460px] w-[460px] rounded-full bg-cyan-500/25 blur-[140px] animate-blob animation-delay-4000" />
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
            }}
          />
        </div>
        {children}
      </body>
    </html>
  );
}
