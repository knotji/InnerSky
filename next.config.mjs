const csp = [
  "default-src 'self'",
  // The page carries one line of script of its own, and Next.js adds more. Its debugging tools need eval, only while developing.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'"
].join("; ");

const headers = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The camera button opens the phone's own camera app, which needs none of these.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: csp }
];

/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  // The old address on Vercel sends everyone here, so links shared before the move still open.
  redirects: async () => [
    { source: "/:path*", has: [{ type: "host", value: ".*\\.vercel\\.app" }], destination: "https://innersky.knotji.dev/:path*", permanent: true }
  ],
  headers: () => [{ source: "/(.*)", headers }]
};
