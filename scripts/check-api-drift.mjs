#!/usr/bin/env node
// CI guard: regenerates the OpenAPI document + Postman collection in memory and
// compares them to the committed files under apps/docs/public. Fails if they
// differ — i.e. the API (routes or contracts) changed but the docs were not
// regenerated. Fix by running `npm run docs:api` and committing the result.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractRoutes } from "./extract-routes.mjs";
import { buildDocument } from "./openapi/build.mjs";
import { toPostman } from "./openapi/postman.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const OUT_DIR = join(ROOT, "apps/docs/public");
const baseUrl = process.env.API_BASE_URL || "http://localhost:4000";
const version =
  JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version ||
  "0.0.0";

const routes = extractRoutes();
const doc = buildDocument({ routes, version });
const postman = toPostman(doc, baseUrl);

const expected = {
  "apps/docs/public/openapi.json": `${JSON.stringify(doc, null, 2)}\n`,
  "apps/docs/public/vms.postman_collection.json": `${JSON.stringify(postman, null, 2)}\n`,
};

let drift = false;
for (const [rel, want] of Object.entries(expected)) {
  let have = "";
  try {
    have = readFileSync(join(ROOT, rel), "utf8");
  } catch {
    have = "";
  }
  if (have !== want) {
    drift = true;
    console.error(`✗ ${rel} is out of date.`);
  } else {
    console.log(`✓ ${rel} is current.`);
  }
}

// Coverage sanity: every extracted route must be present in the committed spec.
const committed = JSON.parse(
  readFileSync(join(OUT_DIR, "openapi.json"), "utf8"),
);
const missing = routes.filter(
  (r) => !committed.paths?.[r.path]?.[r.method.toLowerCase()],
);
if (missing.length) {
  drift = true;
  console.error(
    `✗ ${missing.length} route(s) missing from the committed spec:`,
  );
  for (const r of missing)
    console.error(`    ${r.method} ${r.path} (${r.controller}.${r.handler})`);
}

if (drift) {
  console.error(
    "\nAPI docs are stale. Run `npm run docs:api` and commit apps/docs/public/*.json.",
  );
  process.exit(1);
}
console.log(`\nAPI docs are in sync (${routes.length} routes).`);
