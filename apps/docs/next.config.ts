import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Standalone output so the docs app can ship as a self-contained server
  // (AWS container / Node host). Vercel ignores this and builds natively.
  // DOCS_OUTPUT=export instead produces the fully static site that
  // deploy-docs.sh ships to S3 + CloudFront (docs-hosting/); the headers()
  // below don't survive export, so CloudFront re-adds X-Robots-Tag there.
  output: process.env.DOCS_OUTPUT === "export" ? "export" : "standalone",
  // In a monorepo, trace from the workspace root so the standalone bundle
  // includes the hoisted node_modules.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  async headers() {
    // The API reference is intended for internal sharing; keep it out of search
    // engines even though it is not password-gated.
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
