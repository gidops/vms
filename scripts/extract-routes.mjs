#!/usr/bin/env node
// Static extraction of HTTP routes from the NestJS backend controllers.
// Parses @Controller / @Get|@Post|@Patch|@Put|@Delete / auth decorators /
// ZodValidationPipe(Schema) without booting the app or touching a DB.
//
// Output: JSON array of { method, path, controller, handler, auth, httpCode,
//   body, query, params } sorted by path+method. Used both to author the
//   OpenAPI registry and as the source of truth for the CI drift check.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const SRC = join(ROOT, "apps/backend/src");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith(".controller.ts") && !p.endsWith(".spec.ts"))
      out.push(p);
  }
  return out;
}

const METHOD_DECORATORS = [
  "Get",
  "Post",
  "Put",
  "Patch",
  "Delete",
  "Options",
  "Head",
];

function joinPath(prefix, sub) {
  const parts = [prefix, sub].filter(
    (s) => s !== undefined && s !== null && s !== "",
  );
  let path =
    "/" +
    parts
      .map((s) => String(s).replace(/^\/+|\/+$/g, ""))
      .filter(Boolean)
      .join("/");
  if (path.length > 1) path = path.replace(/\/+$/g, "");
  // NestJS ':param' -> OpenAPI '{param}'
  path = path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
  return path || "/";
}

function paramsOf(path) {
  return [...path.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]);
}

function extractController(file) {
  const text = readFileSync(file, "utf8");
  const ctrlName =
    (text.match(/export class (\w+Controller)/) || [])[1] || "Unknown";
  const ctrlMatch = text.match(
    /@Controller\(\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)?\s*\)/,
  );
  const prefix = ctrlMatch
    ? (ctrlMatch[1] ?? ctrlMatch[2] ?? ctrlMatch[3] ?? "")
    : "";

  const routes = [];
  // Scan for method decorators and look at the decorator block that follows
  // up to the handler signature.
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(
      new RegExp(
        `^\\s*@(${METHOD_DECORATORS.join("|")})\\(\\s*(?:'([^']*)'|"([^"]*)"|\`([^\`]*)\`)?`,
      ),
    );
    if (!m) continue;
    const httpMethod = m[1].toUpperCase();
    const sub = m[2] ?? m[3] ?? m[4] ?? "";

    // The handler block runs from this method decorator down to the next route
    // decorator — it holds decorators placed *below* @Get/@Post (e.g.
    // @RequirePermissions) and the handler params. Decorators placed *above*
    // the method decorator (e.g. @Public, @HttpCode) are gathered separately by
    // scanning upward over the contiguous decorator/comment block.
    const handlerBlock = sliceHandler(text, lines, i);
    const aboveLines = [];
    for (let k = i - 1; k >= 0; k--) {
      const t = lines[k].trim();
      if (
        t === "" ||
        t.startsWith("@") ||
        t.startsWith("//") ||
        t.startsWith("*") ||
        t.startsWith("/*")
      ) {
        aboveLines.unshift(lines[k]);
        continue;
      }
      break;
    }
    // Only the decorators from the block are this route's; exclude the handler
    // body for auth parsing (params still fine). Scope to decorator lines.
    const decoratorContext = aboveLines.join("\n") + "\n" + handlerBlock;

    const isPublic = /@Public\(\)/.test(decoratorContext);
    const reqPerms = matchAllArgs(
      decoratorContext,
      /@RequirePermissions\(([^)]*)\)/g,
    );
    const anyPerms = matchAllArgs(
      decoratorContext,
      /@RequireAnyPermission\(([^)]*)\)/g,
    );
    const httpCode = (decoratorContext.match(/@HttpCode\((\d+)\)/) || [])[1];

    // Handler name: first "xxx(" after the decorator block
    let handler = "";
    for (let k = i + 1; k < Math.min(lines.length, i + 20); k++) {
      const hm = lines[k].match(/^\s*(?:async\s+)?([A-Za-z0-9_]+)\s*\(/);
      if (hm && !lines[k].trim().startsWith("@")) {
        handler = hm[1];
        break;
      }
    }
    const body = (handlerBlock.match(
      /@Body\(\s*new ZodValidationPipe\((\w+)\)/,
    ) || [])[1];
    const query = (handlerBlock.match(
      /@Query\(\s*new ZodValidationPipe\((\w+)\)/,
    ) || [])[1];

    const path = joinPath(prefix, sub);
    routes.push({
      method: httpMethod,
      path,
      controller: ctrlName,
      handler,
      auth: isPublic
        ? "public"
        : reqPerms.length
          ? { all: reqPerms }
          : anyPerms.length
            ? { any: anyPerms }
            : "authenticated",
      httpCode: httpCode ? Number(httpCode) : undefined,
      body: body || undefined,
      query: query || undefined,
      params: paramsOf(path),
      file: relative(ROOT, file),
    });
  }
  return routes;
}

function matchAllArgs(text, re) {
  const out = [];
  let m;
  while ((m = re.exec(text))) {
    const inner = m[1]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => s.replace(/^PERMISSIONS\./, ""));
    out.push(...inner);
  }
  return out;
}

function sliceHandler(text, lines, methodLineIdx) {
  // From the method decorator down to the next route decorator or ~25 lines.
  const start = methodLineIdx;
  let end = Math.min(lines.length, start + 25);
  for (let k = start + 1; k < end; k++) {
    if (
      new RegExp(`^\\s*@(${METHOD_DECORATORS.join("|")})\\(`).test(lines[k])
    ) {
      end = k;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

export function extractRoutes() {
  const files = walk(SRC);
  const all = files.flatMap(extractController);
  all.sort((a, b) =>
    a.path === b.path
      ? a.method.localeCompare(b.method)
      : a.path.localeCompare(b.path),
  );
  return all;
}

// CLI entry: `node scripts/extract-routes.mjs [--count]`
if (import.meta.url === `file://${process.argv[1]}`) {
  const all = extractRoutes();
  if (process.argv.includes("--count")) {
    console.log(
      `${all.length} routes across ${new Set(all.map((r) => r.controller)).size} controllers`,
    );
  } else {
    console.log(JSON.stringify(all, null, 2));
  }
}
