<template>
  <div class="app-frame">
    <div class="app-shell">
      <button
        class="theme-toggle"
        :class="{ 'above-nav': showNav, 'above-foot': showFoot }"
        aria-label="Toggle light/dark mode"
        @click="toggle"
      >
        <span class="theme-icons">
          <svg class="icon-moon" fill="currentColor" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
          <svg class="icon-sun" fill="currentColor" viewBox="0 0 24 24"><path d="M12 3v2m0 14v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M3 12h2m14 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42M12 7a5 5 0 100 10 5 5 0 000-10z" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>
        </span>
      </button>
      <NuxtPage />
      <AppDialog />
      <div v-if="toastMsg" class="toast show">{{ toastMsg }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const { toggle } = useTheme()
const toastMsg = useState<string | null>('toast', () => null)

const showNav = computed(() => ['/', '/insights'].includes(route.path))
const showFoot = computed(() => route.path.startsWith('/workout/confirm'))

useHead({
  title: 'GymTrack',
  meta: [
    { name: 'theme-color', content: '#0a0f1a', id: 'meta-theme' },
    { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' }
  ]
})
</script>
