import { ApiReference } from "@scalar/nextjs-api-reference";

// Renders the VMS API reference with Scalar at the app root ("/"), reading the
// generated spec served statically from public/openapi.json. The configuration
// mirrors Zega's reference (theme "default" follows the OS light/dark setting;
// "modern" layout) so the two read as one family.
// The page is the same for every request; this also lets DOCS_OUTPUT=export
// prerender it into the static site deploy-docs.sh ships.
export const dynamic = "force-static";

const config = {
  url: "/openapi.json",
  pageTitle: "VMS API reference",
  theme: "default" as const,
  layout: "modern" as const,
  defaultOpenAllTags: false,
  hideDownloadButton: false,
  showToolbar: "never" as const,
  hideClientButton: true,
  metaData: { title: "VMS API reference" },
};

export const GET = ApiReference(config);
