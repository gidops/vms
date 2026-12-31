// Minimal OpenAPI -> Postman v2.1 collection converter. Groups requests by tag,
// seeds a {{baseUrl}} variable and a bearer-token auth placeholder. Mirrors the
// spirit of Zega's toPostman so testers can import a collection.

export function toPostman(doc, baseUrl) {
  const folders = new Map();

  for (const [path, methods] of Object.entries(doc.paths || {})) {
    for (const [method, op] of Object.entries(methods)) {
      const tag = (op.tags && op.tags[0]) || "Default";
      if (!folders.has(tag)) folders.set(tag, []);

      const pathSegments = path.split("/").filter(Boolean);
      const query = (op.parameters || [])
        .filter((p) => p.in === "query")
        .map((p) => ({
          key: p.name,
          value: "",
          disabled: !p.required,
          description: p.description,
        }));

      const request = {
        name: op.summary || `${method.toUpperCase()} ${path}`,
        request: {
          method: method.toUpperCase(),
          header: [{ key: "Content-Type", value: "application/json" }],
          url: {
            raw: `{{baseUrl}}${path}${query.length ? "?" + query.map((q) => `${q.key}=`).join("&") : ""}`,
            host: ["{{baseUrl}}"],
            path: pathSegments.map((s) =>
              s.startsWith("{") ? `:${s.slice(1, -1)}` : s,
            ),
            query: query.length ? query : undefined,
          },
          auth:
            op.security && op.security.length === 0
              ? { type: "noauth" }
              : undefined,
          description: op.description,
        },
      };

      if (op.requestBody) {
        request.request.body = {
          mode: "raw",
          raw: "{}",
          options: { raw: { language: "json" } },
        };
      }
      folders.get(tag).push(request);
    }
  }

  return {
    info: {
      name: doc.info?.title || "API",
      _postman_id: "vms-api-collection",
      description: (doc.info?.description || "").split("\n")[0],
      schema:
        "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    auth: {
      type: "bearer",
      bearer: [{ key: "token", value: "{{accessToken}}", type: "string" }],
    },
    variable: [
      { key: "baseUrl", value: baseUrl || "http://localhost:4000" },
      { key: "accessToken", value: "" },
    ],
    item: [...folders.entries()].map(([name, item]) => ({ name, item })),
  };
}
