<template>
  <div class="screen active">
    <div class="topbar-row">
      <button class="btn-icon" @click="navigateTo(returnPath())">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
      </button>
      <h2 class="title">{{ pending?.manual || pending?.provider === 'manual' ? 'Log Exercise' : 'Confirm Detection' }}</h2>
    </div>

    <div class="scroll pad scroll-pad" style="padding-top:16px">
      <div v-if="pending?.photo" class="photo-preview">
        <img :src="pending.photo" alt="Captured">
      </div>

      <div class="detect-card">
        <p class="label" style="margin-bottom:4px">Detected Exercise</p>
        <div class="row">
          <p class="val">{{ pending?.name || '—' }}</p>
          <button class="text-link" type="button" @click="editName">Edit</button>
        </div>
        <p v-if="isCardio" class="cardio-tag">Cardio — log time &amp; level</p>
      </div>

      <div v-if="needsWeightPhoto" class="warn-card">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
        <div>
          <p class="warn-title">{{ pending?.manual ? 'Enter weight' : 'Weight not detected' }}</p>
          <p class="warn-sub">
            {{
              pending?.manual
                ? 'Type the weight, or take a photo of the plates/stack'
                : 'Take a photo showing the weight plates or stack, or enter it manually'
            }}
          </p>
          <div class="warn-actions">
            <button class="btn-warn" type="button" @click="editWeight">Enter Weight</button>
            <button class="btn-warn btn-warn-secondary" type="button" @click="navigateTo('/workout/camera?mode=weight')">
              Take Weight Photo
            </button>
          </div>
        </div>
      </div>

      <div v-else-if="!isCardio && pending?.hasWeight !== false" class="detect-card">
        <p class="label" style="margin-bottom:4px">Detected Weight</p>
        <div class="row" style="gap:12px;align-items:center">
          <p class="val">{{ pending?.weight ?? 0 }}</p>
          <div class="unit-toggle" role="group" aria-label="Weight unit">
            <button type="button" :class="{ active: pending?.weightUnit === 'kg' }" @click="setUnit('kg')">kg</button>
            <button type="button" :class="{ active: pending?.weightUnit === 'lb' }" @click="setUnit('lb')">lb</button>
          </div>
          <button class="text-link" type="button" @click="editWeight">Edit</button>
        </div>
      </div>

      <div v-if="hint" class="hint-card">
        <p class="hint-title">Last time you did this</p>
        <div v-if="hint.kind === 'cardio'" class="hint-stats">
          <div><span class="hlbl">Time</span><span class="hval">{{ formatExerciseDuration(hint.durationSec || 0) }}</span></div>
          <div><span class="hlbl">Level</span><span class="hval">{{ hint.level ?? '—' }}</span></div>
        </div>
        <div v-else class="hint-stats">
          <div><span class="hlbl">Weight</span><span class="hval">{{ formatWeight(hint.weight, hint.weightUnit) }}</span></div>
          <div><span class="hlbl">Sets</span><span class="hval">{{ hint.sets }}</span></div>
          <div><span class="hlbl">Reps</span><span class="hval">{{ hint.reps.join(', ') }}</span></div>
        </div>
      </div>

      <div v-if="canLog && isCardio">
        <p class="sets-title">Log Your Session</p>
        <div class="cardio-fields">
          <div class="set-input">
            <label>Minutes</label>
            <input v-model.number="cardioMinutes" type="number" min="0" max="300" inputmode="numeric">
          </div>
          <div class="set-input">
            <label>Seconds</label>
            <input v-model.number="cardioSeconds" type="number" min="0" max="59" inputmode="numeric">
          </div>
          <div class="set-input">
            <label>Level</label>
            <input v-model.number="cardioLevel" type="number" min="0" max="99" step="0.5" inputmode="decimal">
          </div>
        </div>
      </div>

      <div v-else-if="canLog">
        <p class="sets-title">Log Your Sets</p>
        <div v-for="(set, i) in sets" :key="i" class="set-row">
          <span class="set-num">Set {{ i + 1 }}</span>
          <div class="set-input">
            <label>Reps</label>
            <input v-model.number="set.reps" type="number" min="1" max="99">
          </div>
          <button class="set-del" type="button" @click="sets.splice(i, 1)">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </div>
        <button class="add-set" type="button" @click="sets.push({ reps: hint?.reps[sets.length] || 10, sortOrder: sets.length })">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
          Add Set
        </button>
      </div>
    </div>

    <div class="sticky-foot">
      <button class="btn btn-brand" :disabled="saving || (needsWeightPhoto ? false : !canConfirm)" @click="confirm">
        {{ confirmLabel }}
      </button>
    </div>

    <ExercisePicker
      :open="pickerOpen"
      :initial-query="pickerQuery"
      @close="pickerOpen = false"
      @select="onPickName"
    />
  </div>
</template>

<script setup lang="ts">
import type { LastExerciseHint, WorkoutSet } from '#shared/types'
import { formatExerciseDuration, resolveExerciseKind } from '#shared/types'
import { formatWeight, normalizeWeightUnit, type WeightUnit } from '#shared/units'

type Pending = {
  photo: string
  name: string
  weight: number | null
  weightUnit: WeightUnit | null
  hasWeight: boolean
  confidence?: number
  provider?: string
  manual?: boolean
}

const route = useRoute()
const { toast } = useToast()
const { askPrompt } = useAppDialog()
const { addExercise, load } = useActiveWorkout()
const { getAppendWorkoutId, returnPath } = useWorkoutTarget()

const pending = ref<Pending | null>(null)
const hint = ref<LastExerciseHint | null>(null)
const sets = ref<WorkoutSet[]>([])
const pickerOpen = ref(false)
const pickerQuery = ref('')
const cardioMinutes = ref(20)
const cardioSeconds = ref(0)
const cardioLevel = ref(5)
const saving = ref(false)

const isCardio = computed(() =>
  pending.value
    ? resolveExerciseKind(pending.value.name, pending.value.hasWeight) === 'cardio'
    : false
)

const needsWeightPhoto = computed(
  () => !isCardio.value && Boolean(pending.value?.hasWeight) && pending.value?.weight === null
)
const canLog = computed(() => pending.value && !needsWeightPhoto.value)
const cardioDurationSec = computed(
  () => Math.max(0, Number(cardioMinutes.value) || 0) * 60 + Math.max(0, Number(cardioSeconds.value) || 0)
)
const canConfirm = computed(() => {
  if (!canLog.value) return false
  if (isCardio.value) return cardioDurationSec.value > 0
  return sets.value.some((s) => s.reps > 0)
})
const confirmLabel = computed(() => {
  if (saving.value) return 'Saving…'
  if (needsWeightPhoto.value) return 'Enter Weight to Continue'
  if (isCardio.value) return 'Confirm & Log Session'
  return 'Confirm & Log Sets'
})

function isUnknownName(name: string) {
  return !name || name.trim().toLowerCase() === 'unknown exercise'
}

function applyHint(next: LastExerciseHint | null) {
  hint.value = next
  if (!next) return
  if (next.kind === 'cardio' || resolveExerciseKind(next.name) === 'cardio') {
    const sec = next.durationSec || 20 * 60
    cardioMinutes.value = Math.floor(sec / 60)
    cardioSeconds.value = sec % 60
    if (next.level != null) cardioLevel.value = Number(next.level)
    return
  }
  if (next.reps?.length) {
    sets.value = next.reps.map((r, i) => ({ reps: r, sortOrder: i }))
  }
}

onMounted(async () => {
  if (!load() && !getAppendWorkoutId()) {
    await navigateTo('/')
    return
  }
  const raw = sessionStorage.getItem('gt_pending_exercise')
  if (!raw) {
    await navigateTo(returnPath())
    return
  }
  const parsed = JSON.parse(raw) as Pending
  if (route.query.manualWeight === '1') {
    parsed.manual = true
    parsed.hasWeight = true
  }
  if (!parsed.hasWeight || resolveExerciseKind(parsed.name, parsed.hasWeight) === 'cardio') {
    parsed.weight = 0
    parsed.weightUnit = 'kg'
  } else if (parsed.weight !== null) {
    parsed.weightUnit = normalizeWeightUnit(parsed.weightUnit, 'kg')
  }
  pending.value = parsed

  if (isUnknownName(parsed.name) || parsed.manual) {
    pickerQuery.value = isUnknownName(parsed.name) ? '' : parsed.name
    pickerOpen.value = isUnknownName(parsed.name)
  }

  try {
    const data = await $fetch<{ hint: LastExerciseHint | null }>('/api/workouts/hint', {
      query: { name: pending.value.name }
    })
    applyHint(data.hint)
    if (data.hint?.reps?.length && resolveExerciseKind(parsed.name, parsed.hasWeight) !== 'cardio') {
      return
    }
  } catch {
    // ignore
  }
  if (resolveExerciseKind(parsed.name, parsed.hasWeight) !== 'cardio' && !sets.value.length) {
    sets.value = [{ reps: 10, sortOrder: 0 }]
  }
})

function persistPending() {
  if (pending.value) sessionStorage.setItem('gt_pending_exercise', JSON.stringify(pending.value))
}

function editName() {
  const name = pending.value?.name || ''
  pickerQuery.value = isUnknownName(name) ? '' : name
  pickerOpen.value = true
}

async function onPickName(name: string) {
  if (!pending.value) return
  pending.value.name = name
  if (resolveExerciseKind(name, pending.value.hasWeight) === 'cardio') {
    pending.value.hasWeight = false
    pending.value.weight = 0
    pending.value.weightUnit = 'kg'
  }
  persistPending()
  try {
    const data = await $fetch<{ hint: LastExerciseHint | null }>('/api/workouts/hint', {
      query: { name }
    })
    applyHint(data.hint)
  } catch {
    // keep current values
  }
}

function setUnit(unit: WeightUnit) {
  if (!pending.value) return
  pending.value.weightUnit = unit
  persistPending()
}

async function editWeight() {
  const next = await askPrompt({
    title: 'Edit weight',
    value: String(pending.value?.weight ?? 0),
    inputLabel: 'Weight',
    inputType: 'number',
    inputMode: 'decimal',
    confirmLabel: 'Save'
  })
  if (next !== null && pending.value && !Number.isNaN(Number(next))) {
    pending.value.weight = Number(next)
    pending.value.hasWeight = true
    if (!pending.value.weightUnit) pending.value.weightUnit = 'kg'
    persistPending()
  }
}

async function confirm() {
  if (!pending.value || saving.value) return
  if (needsWeightPhoto.value) {
    editWeight()
    return
  }

  const kind = resolveExerciseKind(pending.value.name, pending.value.hasWeight)
  let exercise: Parameters<typeof addExercise>[0] | null = null

  if (kind === 'cardio') {
    if (cardioDurationSec.value <= 0) {
      toast('Enter a session time')
      return
    }
    exercise = {
      name: pending.value.name,
      kind: 'cardio',
      weight: 0,
      weightUnit: 'kg',
      durationSec: cardioDurationSec.value,
      level: Number(cardioLevel.value) || 0,
      photoUrl: pending.value.photo,
      sortOrder: 0,
      sets: []
    }
  } else {
    const validSets = sets.value.filter((s) => s.reps > 0)
    if (!validSets.length) {
      toast('Add at least one set')
      return
    }
    exercise = {
      name: pending.value.name,
      kind: 'strength',
      weight: pending.value.weight ?? 0,
      weightUnit: normalizeWeightUnit(pending.value.weightUnit, 'kg'),
      durationSec: null,
      level: null,
      photoUrl: pending.value.photo,
      sortOrder: 0,
      sets: validSets.map((s, i) => ({ reps: s.reps, sortOrder: i }))
    }
  }

  const appendId = getAppendWorkoutId()
  if (appendId) {
    const payload = {
      ...exercise,
      photoUrl:
        typeof exercise.photoUrl === 'string' && exercise.photoUrl.startsWith('data:')
          ? null
          : exercise.photoUrl
    }
    saving.value = true
    try {
      await $fetch(`/api/workouts/${appendId}/exercises`, { method: 'POST', body: payload })
    } catch (e: unknown) {
      saving.value = false
      const err = e as { data?: { statusMessage?: string }; statusMessage?: string; message?: string }
      toast(err.data?.statusMessage || err.statusMessage || err.message || 'Failed to add exercise')
      return
    }
    sessionStorage.removeItem('gt_pending_exercise')
    toast('Exercise added')
    await navigateTo(`/workout/summary/${appendId}`)
    return
  }

  addExercise(exercise)
  sessionStorage.removeItem('gt_pending_exercise')
  toast('Exercise logged!')
  await navigateTo('/workout')
}
</script>

<style scoped>
.unit-toggle {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
}
.unit-toggle button {
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  background: var(--bg2);
}
.unit-toggle button.active {
  background: rgba(16, 185, 129, 0.18);
  color: var(--brand2);
}
.cardio-tag {
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand2);
}
.cardio-fields {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 10px;
}
.cardio-fields .set-input {
  width: 100%;
}
.cardio-fields input {
  width: 100%;
}
.warn-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.warn-actions .btn-warn {
  margin-top: 0;
}
.btn-warn-secondary {
  background: transparent !important;
  color: #fde68a !important;
  border: 1px solid rgba(245, 158, 11, 0.45);
}
</style>
