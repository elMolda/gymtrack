<template>
  <Teleport to="body">
    <div v-if="open" class="picker-root" @keydown.esc.prevent="close">
      <button type="button" class="picker-backdrop" aria-label="Close" @click="close" />
      <div class="picker-sheet" role="dialog" aria-modal="true" aria-label="Choose exercise">
        <div class="picker-handle" />
        <div class="picker-header">
          <h3>Choose exercise</h3>
          <button type="button" class="text-link" @click="close">Cancel</button>
        </div>

        <div class="picker-search">
          <input
            ref="inputEl"
            v-model="query"
            type="search"
            enterkeyhint="search"
            placeholder="Search exercises…"
            autocomplete="off"
            autocapitalize="words"
          >
        </div>

        <div class="picker-list">
          <p v-if="pending" class="picker-empty">Searching…</p>
          <template v-else>
            <button
              v-if="customName"
              type="button"
              class="picker-item picker-custom"
              @click="select(customName)"
            >
              <span class="picker-name">Use “{{ customName }}”</span>
              <span class="picker-badge">Custom</span>
            </button>
            <p v-if="!results.length && !customName" class="picker-empty">No matches. Type a name to use it.</p>
            <button
              v-for="item in results"
              :key="item.source + ':' + item.name"
              type="button"
              class="picker-item"
              @click="select(item.name)"
            >
              <span class="picker-name">{{ item.name }}</span>
              <span v-if="item.source === 'history'" class="picker-badge">Yours</span>
            </button>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
type Suggestion = { name: string; source: 'history' | 'catalog' }

const props = defineProps<{
  open: boolean
  initialQuery?: string
}>()

const emit = defineEmits<{
  close: []
  select: [name: string]
}>()

const query = ref('')
const results = ref<Suggestion[]>([])
const pending = ref(false)
const inputEl = ref<HTMLInputElement | null>(null)
let debounceTimer: ReturnType<typeof setTimeout> | null = null

const customName = computed(() => {
  const name = query.value.trim()
  if (name.length < 2) return ''
  const exact = results.value.some((r) => r.name.toLowerCase() === name.toLowerCase())
  return exact ? '' : name
})

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    query.value = props.initialQuery || ''
    await search(query.value)
    await nextTick()
    inputEl.value?.focus()
    inputEl.value?.select()
  }
)

watch(query, (q) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => search(q), 180)
})

async function search(q: string) {
  pending.value = true
  try {
    const data = await $fetch<{ results: Suggestion[] }>('/api/exercises/search', {
      query: { q, limit: 24 }
    })
    results.value = data.results
  } catch {
    results.value = []
  } finally {
    pending.value = false
  }
}

function select(name: string) {
  emit('select', name)
  emit('close')
}

function close() {
  emit('close')
}
</script>

<style scoped>
.picker-root {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.picker-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  border: none;
}
.picker-sheet {
  position: relative;
  width: 100%;
  max-width: var(--shell, 430px);
  max-height: min(78dvh, 640px);
  background: var(--bg2);
  border: 1px solid var(--border);
  border-bottom: none;
  border-radius: 20px 20px 0 0;
  display: flex;
  flex-direction: column;
  animation: slideUp 0.22s ease;
  padding-bottom: max(12px, env(safe-area-inset-bottom));
}
.picker-handle {
  width: 36px;
  height: 4px;
  border-radius: 999px;
  background: var(--border-dash);
  margin: 10px auto 0;
}
.picker-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px 8px;
}
.picker-header h3 {
  font-size: 16px;
  font-weight: 700;
}
.picker-search {
  padding: 0 16px 10px;
}
.picker-search input {
  width: 100%;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg3);
  font-size: 15px;
}
.picker-list {
  overflow-y: auto;
  padding: 0 8px 8px;
  -webkit-overflow-scrolling: touch;
}
.picker-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
  padding: 14px 12px;
  border-radius: 12px;
  color: var(--text);
}
.picker-item:active,
.picker-item:hover {
  background: var(--bg3);
}
.picker-name {
  font-size: 15px;
  font-weight: 600;
}
.picker-badge {
  font-size: 11px;
  font-weight: 700;
  color: var(--brand2);
  background: rgba(16, 185, 129, 0.12);
  padding: 4px 8px;
  border-radius: 999px;
}
.picker-empty {
  text-align: center;
  color: var(--dim);
  font-size: 13px;
  padding: 28px 12px;
}
.picker-custom .picker-name {
  color: var(--brand2);
}
</style>
