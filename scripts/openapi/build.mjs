// Assembles an OpenAPI 3.0.3 document for the VMS backend from:
//   - the statically-extracted controller routes (method/path/auth/body/query),
//   - the @vms/contracts zod schemas (request + response shapes), and
//   - curated per-route response overrides.
// Pure and NestJS-free so it can run in a plain `node` script.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { zodToJsonSchema } from "zod-to-json-schema";
import * as contracts from "@vms/contracts";
import { paginated } from "@vms/contracts";
import {
  OPENAPI_INFO,
  SERVERS,
  SECURITY_SCHEMES,
  GLOBAL_SECURITY,
  CONTROLLER_TAG,
  TAGS,
} from "./document.mjs";
import { ROUTE_OVERRIDES, LOCAL_QUERY_PARAMS } from "./overrides.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");

const z2j = (schema) =>
  zodToJsonSchema(schema, { target: "openApi3", $refStrategy: "none" });

// ---- Summaries from docs/api.md "Purpose" columns -------------------------
// Rows look like: | GET | `/auth/login` | public | Log in; returns ... |
function parseApiMdPurposes() {
  const map = {};
  let text;
  try {
    text = readFileSync(join(ROOT, "docs/api.md"), "utf8");
  } catch {
    return map;
  }
  for (const line of text.split("\n")) {
    const m = line.match(
      /^\|\s*(GET|POST|PUT|PATCH|DELETE)\s*\|\s*`([^`]+)`\s*\|([^|]*)\|([^|]*)\|/,
    );
    if (!m) continue;
    const method = m[1].toUpperCase();
    const path = m[2].trim().replace(/:([A-Za-z0-9_]+)/g, "{$1}");
    const purpose = m[4].trim().replace(/\s+/g, " ");
    if (purpose) map[`${method} ${path}`] = purpose;
  }
  return map;
}

function humanize(handler) {
  if (!handler) return undefined;
  const words = handler
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---- Component registry ----------------------------------------------------
class Components {
  constructor() {
    this.schemas = {};
  }
  // Register a named @vms/contracts schema and return a $ref to it.
  ref(name) {
    if (!(name in this.schemas)) {
      const schema = contracts[name];
      if (!schema || typeof schema.safeParse !== "function") {
        throw new Error(
          `Unknown contract schema referenced in overrides: "${name}"`,
        );
      }
      this.schemas[name] = z2j(schema);
    }
    return { $ref: `#/components/schemas/${name}` };
  }
  paginatedRef(name) {
    const compName = `Paginated_${name}`;
    if (!(compName in this.schemas)) {
      const item = contracts[name];
      if (!item)
        throw new Error(`Unknown contract schema in paginated: "${name}"`);
      this.schemas[compName] = z2j(paginated(item));
    }
    return { $ref: `#/components/schemas/${compName}` };
  }
  arrayOf(name) {
    return { type: "array", items: this.ref(name) };
  }
}

// ---- Response resolution ---------------------------------------------------
const STANDARD_ERRORS = {
  400: { description: "Validation failed — see `detail`.", content: problem() },
  401: {
    description: "Not signed in, or the access token is invalid/expired.",
    content: problem(),
  },
  403: {
    description: "Signed in but missing the required permission (audited).",
    content: problem(),
  },
  404: { description: "Not found, or not visible to you.", content: problem() },
};

function problem() {
  return {
    "application/problem+json": {
      schema: {
        type: "object",
        properties: {
          type: { type: "string", example: "about:blank" },
          title: { type: "string" },
          status: { type: "integer" },
          detail: { type: "string" },
        },
      },
    },
  };
}

function resolveSuccess(route, override, components) {
  const res = override?.res;
  const status =
    override?.status ?? route.httpCode ?? (route.method === "POST" ? 201 : 200);

  if (res === 204 || status === 204) {
    return { status: 204, body: { description: "No content." } };
  }
  if (res === "download") {
    return {
      status,
      body: {
        description: "File download (CSV or Excel).",
        content: {
          "application/octet-stream": {
            schema: { type: "string", format: "binary" },
          },
        },
      },
    };
  }
  if (res === "png") {
    return {
      status,
      body: {
        description: "PNG image.",
        content: {
          "image/png": { schema: { type: "string", format: "binary" } },
        },
      },
    };
  }

  let schema;
  if (!res) {
    // No curated response; keep the UI honest with a generic object.
    schema = { type: "object", description: "Success." };
  } else if (typeof res === "number") {
    return { status: res, body: { description: "Success." } };
  } else if (typeof res === "object" && res.json) {
    schema = res.json;
  } else if (typeof res === "string" && res.startsWith("paginated:")) {
    schema = components.paginatedRef(res.slice("paginated:".length));
  } else if (typeof res === "string" && res.startsWith("array:")) {
    schema = components.arrayOf(res.slice("array:".length));
  } else if (typeof res === "string") {
    schema = components.ref(res);
  } else {
    schema = { type: "object" };
  }
  return {
    status,
    body: {
      description: "Success.",
      content: { "application/json": { schema } },
    },
  };
}

// ---- Parameters ------------------------------------------------------------
function pathParams(route) {
  return (route.params || []).map((name) => ({
    name,
    in: "path",
    required: true,
    schema:
      name === "id" || /Id$/.test(name)
        ? { type: "string", format: "uuid" }
        : { type: "string" },
  }));
}

function queryParams(route, components) {
  if (!route.query) return [];
  // Controller-local schema we described by hand.
  if (LOCAL_QUERY_PARAMS[route.query]) return LOCAL_QUERY_PARAMS[route.query];
  const schema = contracts[route.query];
  if (!schema) return [];
  const json = z2j(schema);
  const required = new Set(json.required || []);
  return Object.entries(json.properties || {}).map(([name, propSchema]) => ({
    name,
    in: "query",
    required: required.has(name),
    schema: propSchema,
  }));
}

function requestBody(route, components) {
  if (!route.body) return undefined;
  const schema = contracts[route.body];
  if (!schema) return undefined;
  // Register the body as a named component for a clean Scalar model list.
  if (!(route.body in components.schemas))
    components.schemas[route.body] = z2j(schema);
  return {
    required: true,
    content: {
      "application/json": {
        schema: { $ref: `#/components/schemas/${route.body}` },
      },
    },
  };
}

// ---- Security + description ------------------------------------------------
function authDetails(route, override) {
  const isPublic = override?.public || route.auth === "public";
  if (isPublic)
    return { security: [], note: "**Public** — no authentication required." };
  if (route.auth === "authenticated")
    return { security: GLOBAL_SECURITY, note: "Requires a signed-in user." };
  if (route.auth && route.auth.all)
    return {
      security: GLOBAL_SECURITY,
      note: `Requires permission${route.auth.all.length > 1 ? "s" : ""}: ${route.auth.all.map(permLabel).join(" + ")}.`,
    };
  if (route.auth && route.auth.any)
    return {
      security: GLOBAL_SECURITY,
      note: `Requires any of: ${route.auth.any.map(permLabel).join(", ")}.`,
    };
  return { security: GLOBAL_SECURITY, note: "Requires a signed-in user." };
}

// Map PERMISSIONS.VISIT_APPROVE -> `visit:approve`
function permLabel(token) {
  const key = token.replace(/^PERMISSIONS\./, "");
  const val = contracts.PERMISSIONS?.[key];
  return "`" + (val || key.toLowerCase().replace(/_/g, ":")) + "`";
}

// ---- Build -----------------------------------------------------------------
export function buildDocument({ routes, version }) {
  const components = new Components();
  const purposes = parseApiMdPurposes();
  const paths = {};
  const usedTags = new Set();

  for (const route of routes) {
    const key = `${route.method} ${route.path}`;
    const override = ROUTE_OVERRIDES[key] || {};
    const tag = CONTROLLER_TAG[route.controller] || route.controller;
    usedTags.add(tag);

    const auth = authDetails(route, override);
    const success = resolveSuccess(route, override, components);

    const summary =
      override.summary || purposes[key] || humanize(route.handler) || key;
    const descParts = [];
    if (override.description) descParts.push(override.description);
    if (purposes[key] && purposes[key] !== summary)
      descParts.push(purposes[key]);
    descParts.push(auth.note);

    const responses = { [success.status]: success.body };
    // Attach the relevant standard error responses.
    if (auth.security.length) {
      responses[401] = STANDARD_ERRORS[401];
      if (route.auth && (route.auth.all || route.auth.any))
        responses[403] = STANDARD_ERRORS[403];
    }
    if (route.params?.length) responses[404] = STANDARD_ERRORS[404];
    if (route.body || route.query) responses[400] = STANDARD_ERRORS[400];

    const operation = {
      tags: [tag],
      summary,
      description: descParts.filter(Boolean).join("\n\n"),
      operationId: `${route.controller.replace(/Controller$/, "")}_${route.handler}`,
      security: auth.security,
      parameters: [...pathParams(route), ...queryParams(route, components)],
      responses,
    };
    const body = requestBody(route, components);
    if (body) operation.requestBody = body;
    if (!operation.parameters.length) delete operation.parameters;

    const nestPath = route.path;
    paths[nestPath] = paths[nestPath] || {};
    paths[nestPath][route.method.toLowerCase()] = operation;
  }

  // Order tags: declared order first, then any extras.
  const declared = TAGS.filter((t) => usedTags.has(t.name));
  const extras = [...usedTags]
    .filter((n) => !TAGS.some((t) => t.name === n))
    .map((name) => ({ name }));

  return {
    openapi: "3.0.3",
    info: { ...OPENAPI_INFO, version: version || OPENAPI_INFO.version },
    servers: SERVERS,
    tags: [...declared, ...extras],
    security: GLOBAL_SECURITY,
    paths: sortKeys(paths),
    components: {
      securitySchemes: SECURITY_SCHEMES,
      schemas: sortKeys(components.schemas),
    },
  };
}

function sortKeys(obj) {
  return Object.fromEntries(
    Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)),
  );
}
