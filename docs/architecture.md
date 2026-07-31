# GymTrack architecture

Nuxt port of the GasTrack isolation patterns (SvelteKit → Nitro).

## Provider isolation

| Concern | App-facing API | Vendor module (not auto-imported) |
|---|---|---|
| Auth | `server/utils/auth.ts` (`getSessionUser`, `requireUser`) | `server/internal/auth/provider.ts` |
| DB | `server/utils/db` + `queries/*` | Neon HTTP / postgres.js switch |
| Vision | `server/utils/vision.ts` (`getVisionProvider`) | `server/internal/vision/providers/{gemini,mock}.ts` |
| Storage (R2) | reserved env vars | not wired yet |

`server/internal/**` is intentionally outside Nuxt's `server/utils` auto-import so app code cannot reach vendor APIs by accident.

Domain identity lives in `users` (`auth_provider` + `auth_subject`), **not** FK’d to Better Auth’s `user` table — so auth can be swapped later.

## Deploy

- Nitro preset: `cloudflare-pages`
- `wrangler.toml`: `nodejs_compat`, `nodejs_als`
- Secrets via Pages dashboard / `wrangler pages secret put`
- Health: `GET /api/health`

## Local

```bash
cp .env.local.example .env.local
docker compose up -d db
npm run db:migrate
npm run dev
```
