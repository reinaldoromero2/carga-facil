# Carga Fácil

Calculadora de carregamento de caminhões: o usuário cadastra caminhões e tipos de fardo/palete, informa a quantidade de peças que precisa transportar e o app calcula quantos fardos são necessários e simula visualmente se cabem no caminhão selecionado, alertando em vermelho quando a carga excede os limites.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/carga-facil run dev` — run the web frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Frontend: React + Vite (`artifacts/carga-facil`)

## Where things live

- `artifacts/carga-facil` — main web app (calculator, trucks CRUD, bundles CRUD)
- `artifacts/api-server` — Express API (`/trucks`, `/bundles` routes)
- `lib/db/src/schema/trucks.ts`, `lib/db/src/schema/bundles.ts` — DB schema source of truth
- `lib/api-spec/openapi.yaml` — API contract source of truth

## Architecture decisions

- Truck/bundle CRUD lives on the backend (Postgres), but the load-fitting calculation (bundles needed per line item, 2D packing preview, over-limit check) is done entirely client-side in the frontend — there is no backend "calculate" endpoint. Truck and bundle dimensions are fetched via the API and the packing math runs in the browser.
- `Bundle.piecesPerBundle` stores how many pieces (peças) make up one fardo; the frontend converts a user's "quantidade em peças" input into a bundle count via `ceil(pieces / piecesPerBundle)`.

## Product

- `/` — Calculadora: select a truck, add any number of line items (bundle type + pieces quantity), see computed bundle counts and a top-down visual preview of the load; preview turns red when the load exceeds the truck's length or width.
- `/caminhoes` — CRUD for registered trucks (name, comprimento, largura).
- `/fardos` — CRUD for registered bundle/fardo types (name, comprimento, largura, peças por fardo).

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
