import { ApiReference } from "@scalar/nextjs-api-reference";

// Renders the VMS API reference with Scalar at the app root ("/"), reading the
// generated spec served statically from public/openapi.json. The configuration
// mirrors Zega's reference (theme "default" follows the OS light/dark setting;
// "modern" layout) so the two read as one family.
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
