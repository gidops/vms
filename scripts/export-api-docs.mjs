#!/usr/bin/env node
// Generates the VMS OpenAPI document + Postman collection from the backend's
// controllers and the @vms/contracts zod schemas, and writes them where the
// docs app (apps/docs) serves them. Run via `npm run docs:api`.
//
//   - Route list:        static extraction from apps/backend/src/**/*.controller.ts
//   - Request/response:  @vms/contracts (single source of truth)
//   - Version:           the repo's release version (root package.json)
//
// The generated files are committed; CI regenerates and fails on drift so the
// docs can never silently fall behind the code.

import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractRoutes } from "./extract-routes.mjs";
import { buildDocument } from "./openapi/build.mjs";
import { toPostman } from "./openapi/postman.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const OUT_DIR = join(ROOT, "apps/docs/public");

const version =
  JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version ||
  "0.0.0";
const baseUrl = process.env.API_BASE_URL || "http://localhost:4000";

const routes = extractRoutes();
if (routes.length === 0) {
  // Backend source isn't present (e.g. a pruned deploy build). Keep the
  // committed spec untouched rather than overwriting it with an empty doc.
  console.warn(
    "No backend routes found — leaving the committed spec in place.",
  );
  process.exit(0);
}
const doc = buildDocument({ routes, version });
const postman = toPostman(doc, baseUrl);

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(
  join(OUT_DIR, "openapi.json"),
  `${JSON.stringify(doc, null, 2)}\n`,
);
writeFileSync(
  join(OUT_DIR, "vms.postman_collection.json"),
  `${JSON.stringify(postman, null, 2)}\n`,
);

const opCount = Object.values(doc.paths).reduce(
  (n, p) => n + Object.keys(p).length,
  0,
);
const schemaCount = Object.keys(doc.components.schemas).length;
console.log(
  `Wrote apps/docs/public/openapi.json (${opCount} operations across ${doc.tags.length} tags, ` +
    `${schemaCount} schema components, v${version}) and vms.postman_collection.json`,
);
