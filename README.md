# GymTrack

Mobile-first workout tracker built with **Nuxt**. Snap gym equipment, detect exercise/weight via vision, log sets & reps, and see progression insights.

## Stack

- **Nuxt 4** (Nitro → Cloudflare Pages)
- **Neon** Postgres (Drizzle ORM; local Docker Postgres for dev)
- **Better Auth** (email/password + Google)
- **Gemini Flash** vision (isolated behind a mock-capable facade)

The HTML prototype lives at [`prototype.html`](./prototype.html).

## Setup

### Tooling

Requires **Node 22+** and **npm**. Wrangler is a project devDependency (`npx wrangler`).

```bash
cp .env.local.example .env.local
# fill GOOGLE_* and optional GEMINI_API_KEY

docker compose up -d db
npm install
npm run db:generate   # after schema changes
npm run db:migrate
npm run db:seed       # exercise catalog for the name picker
npm run dev           # http://localhost:3000
```

Vision provider is selected with `VISION_PROVIDER`:

| Value | Behavior |
|---|---|
| `gemini` (default) | Google Gemini Flash only — no Workers AI fallback |
| `auto` | Gemini if `GEMINI_API_KEY` is set (falls back to Workers AI), else Workers AI, else mock |
| `workers-ai` | Cloudflare Workers AI (`@cf/meta/llama-3.2-11b-vision-instruct`) |
| `mock` | Local fake detections |

Photos are compressed on the client (max width 1200px JPEG) before upload.

### Google OAuth

Redirect URI: `http://localhost:3000/api/auth/callback/google`  
Production: `{BETTER_AUTH_URL}/api/auth/callback/google`

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Local Nuxt server |
| `npm run build` | Cloudflare Pages build → `dist/` |
| `npm run pages:deploy` | `wrangler pages deploy dist` |
| `npm run db:migrate` | Apply Drizzle migrations |
| `npm run db:seed` | Seed shared exercise catalog (picker) |
| `npm run db:studio` | Drizzle Studio |

## Architecture

See [docs/architecture.md](./docs/architecture.md). Patterns follow [GasTrack](../gastrack) (auth facade, owned `users`, Neon HTTP on edge, env health check).
