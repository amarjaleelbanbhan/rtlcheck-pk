import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import { Providers } from "@/components/providers";
import { THEME_BOOT_SCRIPT } from "@/lib/settings";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "RTLCheck PK — Urdu/English accessibility audit", template: "%s · RTLCheck PK" },
  description:
    "Automated accessibility audit assistant for Urdu, English and RTL websites in Pakistan: axe-core WCAG checks plus Urdu/RTL rules, evidence and fixes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        {/* Static constant (no user data): sets dark class before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans text-[15px] leading-relaxed">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2 focus:shadow"
        >
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 focus:outline-none">
            {children}
          </main>
          <footer className="no-print border-t border-line">
            <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-sm text-muted sm:px-6">
              <p>
                RTLCheck PK is an automated audit assistant, not a certification authority. Automated checks find only part of
                WCAG 2.2; results are not a conformance claim under WCAG or DNP-G.110 (a public-comment draft).
              </p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
