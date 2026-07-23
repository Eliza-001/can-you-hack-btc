/** @type {import('next').NextConfig} */
const nextConfig = {
  // Cross-origin isolation. The in-browser Wavelength wallet stores its data in
  // SQLite-over-OPFS, which needs SharedArrayBuffer — and that only exists on a
  // "cross-origin isolated" page. These two headers turn that on.
  //
  // Safe here: the whole site loads ZERO cross-origin subresources (no external
  // fonts/CDN/images — QR codes are inline data URLs), so require-corp blocks
  // nothing. If you ever add an external asset, it must send CORP/CORS or it
  // won't load. Remove these two headers to fully revert.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
    ];
  },
};

export default nextConfig;
