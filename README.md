# Tremenda Barra

POS rápido (SPA + PWA) para la barra de Tremenda Feria. Comparte la base de datos y las cuentas de Supabase Auth (`owner` y `staff`) de `tremenda-app`.

## Comandos

```bash
pnpm install
pnpm dev           # servidor local contra .env.local
pnpm dev:local     # servidor local contra el Supabase local de ../tremenda-app
pnpm test          # suite de Vitest + Testing Library
pnpm lint          # ESLint
pnpm build         # tsc -b + vite build (genera dist/ + PWA)
pnpm deploy        # build + deploy a Cloudflare Workers Static Assets
```

## Variables de entorno

Copiar `.env.example` a `.env.local` y completar:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

En **Cloudflare Workers Builds**, estas dos variables deben estar configuradas en **Build variables and secrets**, porque Vite las inlinea en tiempo de build (`pnpm build`).

## Esquema de base de datos

Las migraciones viven únicamente en `tremenda-app/supabase/migrations/` (empezando por `20261217000000_bar_module.sql`) para evitar conflictos entre repositorios contra la misma base.
