import { config as loadEnv } from 'dotenv'

// Hydrate process.env before runtimeConfig is evaluated.
// nitro-cloudflare-dev also injects these into CF bindings at request time.
loadEnv({ path: '.env.local' })
loadEnv({ path: '.env' })

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: ['@nuxtjs/tailwindcss', 'nitro-cloudflare-dev'],

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    databaseUrl: process.env.DATABASE_URL || '',
    betterAuthSecret: process.env.BETTER_AUTH_SECRET || '',
    betterAuthUrl: process.env.BETTER_AUTH_URL || '',
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-flash-latest',
    visionProvider: process.env.VISION_PROVIDER || 'gemini',
    workersAiModel: process.env.WORKERS_AI_MODEL || '@cf/meta/llama-3.2-11b-vision-instruct',
    cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID || '',
    cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN || '',
    r2AccountId: process.env.R2_ACCOUNT_ID || '',
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
    r2Bucket: process.env.R2_BUCKET || '',
    r2PublicUrl: process.env.R2_PUBLIC_URL || '',
    public: {
      appName: 'GymTrack'
    }
  },

  nitro: {
    preset: 'cloudflare-pages',
    experimental: {
      // Lets server/utils call useEvent() deep in Better Auth / Drizzle Proxies
      asyncContext: true
    },
    cloudflare: {
      // Keep wrangler.toml at the repo root as the Pages source of truth.
      // Generated dist/_worker.js/wrangler.json was binding AI but not
      // dashboard secrets, which 500'd auth and every data API.
      deployConfig: false,
      nodeCompat: true
    },
  },

  vite: {
    server: {
      watch: { usePolling: false }
    }
  },

  future: {
    compatibilityVersion: 4
  }
})
