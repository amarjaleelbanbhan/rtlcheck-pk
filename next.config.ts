import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  {
    // No nonce-based script-src: the App Router injects inline scripts. These
    // directives still block framing, plugins, base-tag hijacking and
    // cross-origin form posts.
    key: "Content-Security-Policy",
    // connect-src limits where page script can send data (fetch/XHR/WebSocket),
    // so an XSS could not exfiltrate the session Gemini key to arbitrary hosts.
    // Allowed: this origin, Firebase Auth/Firestore (*.googleapis.com) and the
    // Firebase auth domain.
    value:
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; " +
      "connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://*.firebaseio.com",
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
