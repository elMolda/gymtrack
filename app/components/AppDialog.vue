<template>
  <Teleport to="body">
    <div v-if="state.open" class="dialog-root" @keydown.esc.prevent="dismiss">
      <button type="button" class="dialog-backdrop" aria-label="Close" @click="dismiss" />
      <div
        class="dialog-sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="state.title"
        @keydown.enter.prevent="onEnter"
      >
        <div class="dialog-handle" />
        <h3 class="dialog-title">{{ state.title }}</h3>
        <p v-if="state.message" class="dialog-message">{{ state.message }}</p>

        <div v-if="state.mode === 'prompt'" class="dialog-field">
          <label v-if="state.inputLabel" class="label">{{ state.inputLabel }}</label>
          <input
            ref="inputEl"
            class="field"
            :type="state.inputType"
            :inputmode="state.inputMode"
            :value="state.inputValue"
            autocomplete="off"
            @input="onInput"
          >
        </div>

        <div v-if="state.mode === 'actions'" class="dialog-action-list">
          <button
            v-for="action in state.actions"
            :key="action.id"
            type="button"
            class="dialog-action-btn"
            :class="{ danger: action.danger }"
            @click="chooseAction(action.id)"
          >
            {{ action.label }}
          </button>
        </div>

        <div v-if="state.mode === 'actions'" class="dialog-actions single">
          <button type="button" class="btn btn-ghost" @click="dismiss">{{ state.cancelLabel }}</button>
        </div>
        <div v-else class="dialog-actions">
          <button type="button" class="btn btn-ghost" @click="dismiss">{{ state.cancelLabel }}</button>
          <button
            type="button"
            class="btn"
            :class="state.danger ? 'btn-danger' : 'btn-brand'"
            @click="accept"
          >
            {{ state.confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
const { state, setInputValue, accept, chooseAction, dismiss } = useAppDialog()
const inputEl = ref<HTMLInputElement | null>(null)

watch(
  () => state.value.open && state.value.mode === 'prompt',
  async (shouldFocus) => {
    if (!shouldFocus) return
    await nextTick()
    inputEl.value?.focus()
    inputEl.value?.select()
  }
)

function onInput(event: Event) {
  setInputValue((event.target as HTMLInputElement).value)
}

function onEnter() {
  if (state.value.mode === 'actions') return
  accept()
}
</script>

<style scoped>
.dialog-root {
  position: fixed;
  inset: 0;
  z-index: 220;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.dialog-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  border: none;
}
.dialog-sheet {
  position: relative;
  width: 100%;
  max-width: var(--shell, 430px);
  background: var(--bg2);
  border: 1px solid var(--border);
  border-bottom: none;
  border-radius: 20px 20px 0 0;
  padding: 10px 20px calc(20px + env(safe-area-inset-bottom));
  animation: slideUp 0.22s ease;
}
.dialog-handle {
  width: 36px;
  height: 4px;
  border-radius: 999px;
  background: var(--border-dash);
  margin: 0 auto 16px;
}
.dialog-title {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.dialog-message {
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.45;
  color: var(--muted);
}
.dialog-field {
  margin-top: 16px;
}
.dialog-action-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;
}
.dialog-action-btn {
  width: 100%;
  text-align: left;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg3);
  border: 1px solid var(--border);
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.dialog-action-btn:active {
  background: var(--bg4);
}
.dialog-action-btn.danger {
  color: #f87171;
}
.dialog-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 20px;
}
.dialog-actions.single {
  grid-template-columns: 1fr;
}
.btn-danger {
  background: #ef4444;
  color: #fff;
  box-shadow: 0 8px 24px rgba(239, 68, 68, 0.28);
}
.btn-danger:hover {
  background: #dc2626;
}
</style>
