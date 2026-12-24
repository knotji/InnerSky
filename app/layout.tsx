import type { Metadata, Viewport } from "next";
import "@fontsource/mali/thai-400.css";
import "@fontsource/mali/thai-500.css";
import "@fontsource/mali/latin-400.css";
import "@fontsource/mali/latin-500.css";
import { siteDescription, siteName, siteSearch, siteTitle, siteUrl } from "@/lib/site";
import "./globals.css";

const image = { url: "/preview.jpg", width: 1200, height: 630, alt: siteName };

export const viewport: Viewport = { themeColor: "#2c3f73", viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  // Search results get the longer wording. Link previews keep the short, warm one.
  title: siteTitle,
  description: siteSearch,
  applicationName: siteName,
  robots: { googleBot: { "max-image-preview": "large", "max-snippet": -1 } },
  // Set GOOGLE_SITE_VERIFICATION to prove ownership to Google Search Console without touching the code.
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "black-translucent" },
  alternates: { canonical: "/" },
  openGraph: { title: siteName, description: siteDescription, siteName, url: "/", locale: "th_TH", type: "website", images: [image] },
  twitter: { card: "summary_large_image", title: siteName, description: siteDescription, images: [image] }
};

// The sky on the first screen follows the visitor's clock, which only the browser knows. This runs before the first paint.
const hour = `(function(h){document.documentElement.dataset.hour=h<6||h>=19?"night":h<8||h>=16?"dusk":"noon"})(new Date().getHours())`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: hour }} />
        {children}
      </body>
    </html>
  );
}
