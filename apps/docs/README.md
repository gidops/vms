# @vms/docs — VMS API reference

A lightweight, standalone Next.js app that renders the VMS backend's API
reference with [Scalar](https://scalar.com) (same look as `ninestack/zega`:
`default` theme, `modern` layout — the theme follows the viewer's OS light/dark
setting).

It is **deliberately separate** from the VMS backend and frontend: the reference
exposes the full API surface, so it is not served from a backend endpoint.
Instead it is its own deployable app, shared by link with the people who need it.

## How it stays in sync

The spec is generated from the single source of truth — the `@vms/contracts`
zod schemas plus the backend controllers' routes — and committed at
`apps/docs/public/openapi.json`:

```bash
npm run docs:api          # regenerate openapi.json + the Postman collection
npm run docs:api:check    # CI guard: fails if the committed spec is stale
```

CI runs `docs:api:check`, so the docs can never silently fall behind the code.
When you add or change an endpoint, update the contract, then run `docs:api` and
commit the result (see `docs/api.md` → "Adding an endpoint").

## Run it locally

```bash
npm run docs              # from the repo root: regenerate the spec, then serve
# → http://localhost:4100   (API reference)
# → http://localhost:4100/openapi.json
# → http://localhost:4100/vms.postman_collection.json
```

## Deploy

- **Vercel** — set the project root to `apps/docs`; `vercel.json` handles the
  monorepo build. Give it its own domain.
- **AWS / container** — `apps/docs/Dockerfile` (build context = repo root)
  produces a standalone image listening on `:4100`.

Neither deployment is password-gated: access is controlled by who receives the
link. The app sends `X-Robots-Tag: noindex` so it stays out of search engines.
