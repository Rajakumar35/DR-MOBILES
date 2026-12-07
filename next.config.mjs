const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** @type {import("next").NextConfig} */
const config = {
  poweredByHeader: false,
  serverExternalPackages: ["pg", "@node-rs/argon2", "pdfkit"],
  // Product photos (up to 5 MB each) and 360° sets (up to 120 frames) are uploaded through server actions,
  // which Next.js limits to 1 MB by default. Each upload action still checks type, size and the admin's permission.
  // (On Vercel, form posts are limited to 4.5 MB whatever this says; files there go straight to Vercel Blob — see components/DirectUploads.tsx.)
  experimental: { serverActions: { bodySizeLimit: "40mb" } },
  // Files the server reads at run time (invoice fonts, the Excel report template, the logos in public/brand).
  // Hosts like Vercel only ship files that code imports, so list these explicitly.
  outputFileTracingIncludes: { "/**": ["./assets/fonts/**", "./src/server/templates/**", "./public/brand/**", "./node_modules/pdfkit/js/data/**"] },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Uploaded files are served as inert static content.
      { source: "/uploads/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src 'self'; sandbox" }] },
    ];
  },
};
export default config;
