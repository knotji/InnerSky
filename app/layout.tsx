import type { Metadata, Viewport } from "next";
import "@fontsource/mali/thai-400.css";
import "@fontsource/mali/thai-500.css";
import "@fontsource/mali/latin-400.css";
import "@fontsource/mali/latin-500.css";
import { siteDescription, siteName, siteUrl } from "@/lib/site";
import "./globals.css";

const image = { url: "/preview.jpg", width: 1200, height: 630, alt: siteName };

export const viewport: Viewport = { themeColor: "#2c3f73", viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteName,
  description: siteDescription,
  applicationName: siteName,
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "black-translucent" },
  alternates: { canonical: "/" },
  openGraph: { title: siteName, description: siteDescription, siteName, locale: "th_TH", type: "website", images: [image] },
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
