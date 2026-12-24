import Sky from "@/components/Sky";
import { siteName, siteSearch, siteUrl, studio } from "@/lib/site";

// Tells search engines in their own words what this is: a free web app, in Thai, by this studio.
const about = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  alternateName: "InnerSky",
  url: siteUrl,
  description: siteSearch,
  inLanguage: "th",
  image: `${siteUrl}/preview.jpg`,
  publisher: { "@type": "Organization", name: studio.name, url: studio.url }
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about).replace(/</g, "\\u003c") }} />
      <Sky />
    </>
  );
}
