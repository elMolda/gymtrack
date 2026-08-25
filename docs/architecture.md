# GymTrack architecture

Nuxt port of the GasTrack isolation patterns (SvelteKit → Nitro).

## Provider isolation

| Concern | App-facing API | Vendor module (not auto-imported) |
|---|---|---|
| Auth | `server/utils/auth.ts` (`getSessionUser`, `requireUser`) | `server/internal/auth/provider.ts` |
| DB | `server/utils/db` + `queries/*` | Neon HTTP / postgres.js switch |
| Vision | `server/utils/vision.ts` (`getVisionProvider`) | `server/internal/vision/providers/{gemini,workers-ai,mock}.ts` |
| Storage (R2) | reserved env vars | not wired yet |

Vision switch: `VISION_PROVIDER=gemini|auto|workers-ai|mock` (default **gemini**, no Workers AI fallback).  
Workers AI is only used when `VISION_PROVIDER=workers-ai` or `auto`. Binding: Pages `AI` (`wrangler.toml`). Default model: `@cf/meta/llama-3.2-11b-vision-instruct`. Client photos are resized to max width 1200px JPEG before upload.

`server/internal/**` is intentionally outside Nuxt's `server/utils` auto-import so app code cannot reach vendor APIs by accident.

Domain identity lives in `users` (`auth_provider` + `auth_subject`), **not** FK’d to Better Auth’s `user` table — so auth can be swapped later.

## Deploy

- Nitro preset: `cloudflare-pages`
- `wrangler.toml`: `nodejs_compat`, `nodejs_als`, Workers AI binding
- Secrets via Pages dashboard / `wrangler pages secret put`
- Health: `GET /api/health`

## Local

```bash
cp .env.local.example .env.local
docker compose up -d db
npm run db:migrate
npm run dev
```
