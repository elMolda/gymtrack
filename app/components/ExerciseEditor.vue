<template>
  <Teleport to="body">
    <div v-if="open && exercise" class="editor-root" @keydown.esc.prevent="close">
      <button type="button" class="editor-backdrop" aria-label="Close editor" @click="close" />
      <form class="editor-sheet" @submit.prevent="save">
        <div class="dialog-handle" />
        <div class="editor-heading">
          <div>
            <p class="editor-kicker">Edit exercise</p>
            <h3 class="dialog-title">{{ exercise.name }}</h3>
          </div>
          <button type="button" class="editor-close" aria-label="Close" @click="close">×</button>
        </div>

        <label class="editor-field">
          <span class="label">Exercise name</span>
          <input v-model="name" class="field" required autocomplete="off">
        </label>

        <template v-if="kind === 'cardio'">
          <div class="editor-row">
            <label class="editor-field">
              <span class="label">Minutes</span>
              <input v-model.number="minutes" class="field" type="number" min="0" step="1" inputmode="numeric">
            </label>
            <label class="editor-field">
              <span class="label">Level</span>
              <input v-model.number="level" class="field" type="number" min="0" step="0.1" inputmode="decimal">
            </label>
          </div>
        </template>
        <template v-else>
          <div class="editor-row">
            <label class="editor-field">
              <span class="label">Weight</span>
              <input v-model.number="weight" class="field" type="number" min="0" step="0.1" inputmode="decimal">
            </label>
            <label class="editor-field">
              <span class="label">Unit</span>
              <select v-model="weightUnit" class="field">
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </label>
          </div>
          <label class="editor-field">
            <span class="label">Reps per set</span>
            <input v-model="repsText" class="field" placeholder="10, 10, 8" inputmode="text">
          </label>
          <p class="editor-help">Separate each set with commas or spaces.</p>
        </template>

        <div class="editor-actions">
          <button type="button" class="btn btn-ghost" :disabled="saving" @click="remove">Remove</button>
          <button type="submit" class="btn btn-brand" :disabled="saving">
            {{ saving ? 'Saving…' : 'Save changes' }}
          </button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import type { WorkoutExercise } from '#shared/types'
import { resolveExerciseKind } from '#shared/types'
import type { WeightUnit } from '#shared/units'

const props = defineProps<{
  open: boolean
  exercise: WorkoutExercise | null
  saving?: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [patch: Partial<WorkoutExercise>]
  remove: []
}>()

const name = ref('')
const weight = ref(0)
const weightUnit = ref<WeightUnit>('kg')
const repsText = ref('')
const minutes = ref(0)
const level = ref<number | null>(null)

const kind = computed(() => resolveExerciseKind(name.value))

watch(
  () => [props.open, props.exercise] as const,
  () => {
    if (!props.open || !props.exercise) return
    name.value = props.exercise.name
    weight.value = props.exercise.weight
    weightUnit.value = props.exercise.weightUnit
    repsText.value = props.exercise.sets.map((set) => set.reps).join(', ')
    minutes.value = Math.round((props.exercise.durationSec || 0) / 60)
    level.value = props.exercise.level ?? null
  },
  { immediate: true }
)

function close() {
  if (!props.saving) emit('close')
}

function save() {
  const nextName = name.value.trim()
  if (!nextName) return

  if (kind.value === 'cardio') {
    emit('save', {
      name: nextName,
      kind: 'cardio',
      durationSec: Math.max(0, Math.round(Number(minutes.value) || 0) * 60),
      level: level.value == null || Number.isNaN(Number(level.value)) ? null : Number(level.value)
    })
    return
  }

  const reps = repsText.value
    .split(/[\s,]+/)
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)
  if (!reps.length) return

  emit('save', {
    name: nextName,
    kind: 'strength',
    weight: Math.max(0, Number(weight.value) || 0),
    weightUnit: weightUnit.value,
    sets: reps.map((repsValue, sortOrder) => ({ reps: repsValue, sortOrder }))
  })
}

function remove() {
  if (!props.saving) emit('remove')
}
</script>

<style scoped>
.editor-root{position:fixed;inset:0;z-index:230;display:flex;align-items:flex-end;justify-content:center}
.editor-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.62)}
.editor-sheet{position:relative;width:100%;max-width:var(--shell,430px);max-height:90dvh;overflow:auto;background:var(--bg2);border:1px solid var(--border);border-bottom:0;border-radius:20px 20px 0 0;padding:10px 20px calc(20px + env(safe-area-inset-bottom));animation:slideUp .22s ease}
.editor-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:18px}
.editor-kicker{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--brand2);font-weight:700;margin-bottom:3px}
.editor-close{font-size:28px;line-height:1;color:var(--muted);padding:0 4px}
.editor-field{display:flex;flex-direction:column;gap:7px;margin-top:14px;flex:1}
.editor-row{display:flex;gap:10px}.editor-row .editor-field{min-width:0}
.editor-help{font-size:12px;color:var(--muted);margin-top:7px}
.editor-actions{display:grid;grid-template-columns:1fr 1.4fr;gap:10px;margin-top:22px}
</style>
