export default defineNuxtPlugin(() => {
  if (!import.meta.env.PROD) return
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('/sw.js').catch(() => {})
})
