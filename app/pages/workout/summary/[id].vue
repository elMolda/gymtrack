<template>
  <div class="screen active">
    <div class="scroll pad pad-top pad-bot">
      <div class="summary-hero">
        <div class="summary-icon">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        </div>
        <h2 class="title" style="font-size:26px">{{ justSaved ? 'Workout saved' : 'Workout' }}</h2>
        <template v-if="pending && !workout">
          <div class="skel skel-line" style="width:58%;height:14px;margin:12px auto 0" />
        </template>
        <template v-else>
        <button
          type="button"
          class="date-edit"
          :disabled="savingDate || busy || !workout"
          @click="editDate"
        >
          <span>{{ dateLabel }}</span>
          <span class="date-edit-link">{{ savingDate ? 'Saving…' : 'Edit date' }}</span>
        </button>
        <p v-if="justSaved" class="saved-banner">Saved to your history</p>
        <p v-if="loadError && !workout" class="load-error">Couldn’t load workout details. It’s still in your history.</p>
        </template>
      </div>

      <div v-if="pending && !workout">
        <RouteSkeleton variant="summary" />
      </div>
      <div v-else-if="loadError && !workout" class="load-fail">
        <button type="button" class="btn btn-ghost" @click="refresh()">Try again</button>
      </div>
      <template v-else>

      <div class="summary-grid">
        <div class="summary-stat">
          <p class="sv">{{ formatDuration(workout?.durationMs || 0) }}</p>
          <p class="sl">Duration</p>
        </div>
        <div class="summary-stat">
          <p class="sv">{{ workout?.exerciseCount ?? '—' }}</p>
          <p class="sl">Exercises</p>
        </div>
        <div class="summary-stat">
          <p class="sv">{{ volumeLabel }}</p>
          <p class="sl">Volume ({{ displayUnit }})</p>
        </div>
      </div>

      <p class="section-title" style="margin-top:0">Exercises</p>
      <p class="edit-hint">Tap an exercise to edit weight, units, sets, or name</p>
      <div style="margin-bottom:16px">
        <button
          v-for="ex in workout?.exercises || []"
          :key="ex.id || ex.name"
          type="button"
          class="ex-item ex-item-btn"
          :disabled="busy || !ex.id"
          @click="openExerciseEditor(ex)"
        >
          <div class="info">
            <p class="name">{{ ex.name }}</p>
            <p class="meta">
              <template v-if="ex.kind === 'cardio'">{{ formatExerciseMeta(ex) }}</template>
              <template v-else>
                {{ formatWeight(ex.weight, ex.weightUnit) }} · {{ ex.sets.length }}× ({{ ex.sets.map(s => s.reps).join(', ') }})
              </template>
            </p>
          </div>
          <span class="ex-edit-label">Edit</span>
        </button>
      </div>

      <button class="snap-btn" type="button" :disabled="busy" @click="addViaCamera">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
        <span>Add exercise — snap equipment</span>
      </button>
      <button class="manual-btn" type="button" :disabled="busy" @click="addManually">
        Add exercise manually
      </button>

      <button
        class="btn btn-brand resume-btn"
        type="button"
        :disabled="busy"
        @click="resumeWorkout"
      >
        {{ justSaved ? 'Not done? Resume workout' : 'Resume workout' }}
      </button>

      <ExerciseEditor
        :open="Boolean(editingExercise)"
        :exercise="editingExercise"
        :saving="busy"
        @close="editingExercise = null"
        @save="saveEditedExercise"
        @remove="removeEditedExercise"
      />

      <button class="btn-delete" type="button" :disabled="busy" @click="removeWorkout">
        {{ deleting ? 'Deleting…' : 'Delete this workout' }}
      </button>
      </template>

      <button class="btn btn-ghost home-btn" @click="navigateTo('/')">Back to Home</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WorkoutExercise, WorkoutSummary } from '#shared/types'
import { formatDuration, formatExerciseMeta } from '#shared/types'
import { formatWeight, fromKg, roundWeight, type WeightUnit } from '#shared/units'
import { fetchErrorMessage } from '~/utils/image'

const route = useRoute()
const { user } = useAppUser()
const { toast } = useToast()
const { askConfirm, askPrompt, askActions } = useAppDialog()
const { load, save } = useActiveWorkout()
const { setAppendWorkoutId } = useWorkoutTarget()
const id = computed(() => String(route.params.id))
const justSaved = computed(() => route.query.saved === '1')
const deleting = ref(false)
const savingDate = ref(false)
const savingExercise = ref(false)
const editingExercise = ref<WorkoutExercise | null>(null)
const resuming = ref(false)
const busy = computed(() => deleting.value || savingDate.value || savingExercise.value || resuming.value)

const {
  data,
  error: loadError,
  pending,
  refresh
} = await useLazyFetch<{ workout: WorkoutSummary }>(() => `/api/workouts/${id.value}`, {
  // Don't throw out of setup on a transient fetch failure — keep the confirmation chrome.
  default: () => null
})
onMounted(() => {
  setAppendWorkoutId(null)
  refresh()
})
const workout = computed(() => data.value?.workout ?? null)
const displayUnit = computed<WeightUnit>(() => user.value?.displayWeightUnit || 'kg')
const volumeLabel = computed(() => {
  if (!workout.value) return '—'
  return String(roundWeight(fromKg(workout.value.volumeKg, displayUnit.value), 0))
})

const dateLabel = computed(() => {
  const iso = workout.value?.finishedAt || workout.value?.startedAt
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
})

/** Format an ISO instant for `<input type="datetime-local">` in local time. */
function toDatetimeLocalValue(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function beginAddExercise() {
  if (!workout.value || busy.value) return false
  setAppendWorkoutId(id.value)
  return true
}

function addViaCamera() {
  if (!beginAddExercise()) return
  navigateTo('/workout/camera?mode=equipment')
}

function addManually() {
  if (!beginAddExercise()) return
  sessionStorage.setItem(
    'gt_pending_exercise',
    JSON.stringify({
      photo: '',
      name: 'Unknown Exercise',
      weight: null,
      weightUnit: 'kg',
      hasWeight: true,
      confidence: 0,
      provider: 'manual',
      manual: true
    })
  )
  navigateTo('/workout/confirm')
}

async function resumeWorkout() {
  if (!workout.value || resuming.value) return
  const existing = load()
  if (existing?.persistedId === workout.value.id) {
    setAppendWorkoutId(null)
    await navigateTo('/workout')
    return
  }
  if (existing && existing.exercises.length && existing.persistedId !== workout.value.id) {
    const ok = await askConfirm({
      title: 'Replace active workout?',
      message:
        'You already have a workout in progress. Resuming this one replaces that session. Workouts already in history are not deleted.',
      confirmLabel: 'Resume this one',
      cancelLabel: 'Cancel',
      danger: true
    })
    if (!ok) return
  } else {
    const ok = await askConfirm({
      title: 'Resume workout?',
      message: 'The timer continues from the duration already logged. Add more exercises, then tap Finish when you’re done.',
      confirmLabel: 'Resume',
      cancelLabel: 'Not now'
    })
    if (!ok) return
  }

  resuming.value = true
  setAppendWorkoutId(null)
  save({
    startedAt: workout.value.startedAt,
    exercises: workout.value.exercises,
    persistedId: workout.value.id,
    completedDurationMs: workout.value.durationMs || 0,
    resumedAt: new Date().toISOString()
  })
  toast('Workout resumed')
  await navigateTo('/workout')
}

async function patchExercise(exerciseId: string, body: Record<string, unknown>) {
  savingExercise.value = true
  try {
    const res = await $fetch<{ workout: WorkoutSummary }>(
      `/api/workouts/${id.value}/exercises/${exerciseId}`,
      { method: 'PATCH', body }
    )
    data.value = { workout: res.workout }
    toast('Exercise updated')
  } catch (e: unknown) {
    toast(fetchErrorMessage(e, 'Failed to update exercise'))
  } finally {
    savingExercise.value = false
  }
}

function openExerciseEditor(exercise: WorkoutExercise) {
  if (savingExercise.value || !exercise.id) return
  editingExercise.value = exercise
}

async function saveEditedExercise(patch: Partial<WorkoutExercise>) {
  const exercise = editingExercise.value
  if (!exercise?.id) return
  const { id: _id, photoUrl: _photoUrl, sortOrder: _sortOrder, ...body } = {
    ...patch,
    sets: patch.sets?.map((set, sortOrder) => ({ reps: set.reps, sortOrder }))
  }
  await patchExercise(exercise.id, body)
  if (!savingExercise.value) editingExercise.value = null
}

async function removeEditedExercise() {
  const exercise = editingExercise.value
  if (!exercise?.id) return
  const ok = await askConfirm({
    title: 'Remove exercise?',
    message: `Remove “${exercise.name}” from this workout.`,
    confirmLabel: 'Remove',
    cancelLabel: 'Keep',
    danger: true
  })
  if (!ok) return
  savingExercise.value = true
  try {
    const res = await $fetch<{ workout: WorkoutSummary }>(
      `/api/workouts/${id.value}/exercises/${exercise.id}`,
      { method: 'DELETE' }
    )
    data.value = { workout: res.workout }
    editingExercise.value = null
    toast('Exercise removed')
  } catch (e: unknown) {
    toast(fetchErrorMessage(e, 'Failed to remove exercise'))
  } finally {
    savingExercise.value = false
  }
}

async function editExercise(ex: WorkoutExercise) {
  if (savingExercise.value || !ex.id) return

  if (ex.kind === 'cardio') {
    const action = await askActions({
      title: ex.name,
      message: 'What do you want to change?',
      actions: [
        { id: 'name', label: 'Edit name' },
        { id: 'time', label: 'Edit time' },
        { id: 'level', label: 'Edit level' }
      ]
    })
    if (!action) return

    if (action === 'name') {
      const next = await askPrompt({
        title: 'Exercise name',
        value: ex.name,
        inputLabel: 'Name',
        confirmLabel: 'Save'
      })
      if (next === null || !next.trim()) return
      await patchExercise(ex.id, { name: next.trim() })
      return
    }

    if (action === 'time') {
      const mins = Math.floor((ex.durationSec || 0) / 60)
      const next = await askPrompt({
        title: 'Session time',
        message: 'Enter total minutes',
        value: String(mins || 20),
        inputLabel: 'Minutes',
        inputType: 'number',
        inputMode: 'numeric',
        confirmLabel: 'Save'
      })
      if (next === null) return
      const m = Number(next)
      if (Number.isNaN(m) || m < 0) {
        toast('Enter a valid time')
        return
      }
      await patchExercise(ex.id, { durationSec: Math.round(m * 60) })
      return
    }

    if (action === 'level') {
      const next = await askPrompt({
        title: 'Level',
        value: String(ex.level ?? 0),
        inputLabel: 'Level',
        inputType: 'number',
        inputMode: 'decimal',
        confirmLabel: 'Save'
      })
      if (next === null) return
      const lvl = Number(next)
      if (Number.isNaN(lvl)) {
        toast('Enter a valid level')
        return
      }
      await patchExercise(ex.id, { level: lvl })
    }
    return
  }

  const otherUnit: WeightUnit = ex.weightUnit === 'kg' ? 'lb' : 'kg'
  const action = await askActions({
    title: ex.name,
    message: 'What do you want to change?',
    actions: [
      { id: 'name', label: 'Edit name' },
      { id: 'weight', label: 'Edit weight' },
      { id: 'unit', label: `Switch units to ${otherUnit}` },
      { id: 'sets', label: 'Edit sets / reps' }
    ]
  })
  if (!action) return

  if (action === 'name') {
    const next = await askPrompt({
      title: 'Exercise name',
      value: ex.name,
      inputLabel: 'Name',
      confirmLabel: 'Save'
    })
    if (next === null || !next.trim()) return
    await patchExercise(ex.id, { name: next.trim() })
    return
  }

  if (action === 'weight') {
    const next = await askPrompt({
      title: 'Weight',
      message: `Current unit: ${ex.weightUnit}`,
      value: String(ex.weight),
      inputLabel: `Weight (${ex.weightUnit})`,
      inputType: 'number',
      inputMode: 'decimal',
      confirmLabel: 'Save'
    })
    if (next === null) return
    const w = Number(next)
    if (Number.isNaN(w) || w < 0) {
      toast('Enter a valid weight')
      return
    }
    await patchExercise(ex.id, { weight: w })
    return
  }

  if (action === 'unit') {
    // Relabel only — do not convert the number (fixes wrong-unit mistakes).
    const ok = await askConfirm({
      title: `Use ${otherUnit}?`,
      message: `Keep ${ex.weight} and change the unit from ${ex.weightUnit} to ${otherUnit}. The number is not converted.`,
      confirmLabel: `Switch to ${otherUnit}`,
      cancelLabel: 'Cancel'
    })
    if (!ok) return
    await patchExercise(ex.id, { weightUnit: otherUnit })
    return
  }

  if (action === 'sets') {
    const next = await askPrompt({
      title: 'Sets & reps',
      message: 'Comma-separated reps per set, e.g. 10, 10, 8',
      value: ex.sets.map((s) => s.reps).join(', '),
      inputLabel: 'Reps',
      confirmLabel: 'Save'
    })
    if (next === null) return
    const reps = next
      .split(/[,\s]+/)
      .map((p) => Number(p.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0)
    if (!reps.length) {
      toast('Enter at least one rep count')
      return
    }
    await patchExercise(ex.id, {
      sets: reps.map((r, i) => ({ reps: r, sortOrder: i }))
    })
  }
}

async function editDate() {
  if (savingDate.value || !workout.value) return
  const current = workout.value.finishedAt || workout.value.startedAt
  if (!current) return

  const next = await askPrompt({
    title: 'Edit workout date',
    message: 'Duration stays the same — start and finish move together.',
    value: toDatetimeLocalValue(current),
    inputLabel: 'Date & time',
    inputType: 'datetime-local',
    confirmLabel: 'Save'
  })
  if (next === null || !next.trim()) return

  // datetime-local has no timezone; interpret as local wall time
  const when = new Date(next)
  if (Number.isNaN(when.getTime())) {
    toast('Invalid date')
    return
  }

  savingDate.value = true
  try {
    const res = await $fetch<{ workout: WorkoutSummary }>(`/api/workouts/${id.value}`, {
      method: 'PATCH',
      body: { when: when.toISOString() }
    })
    data.value = { workout: res.workout }
    toast('Date updated')
  } catch (e: unknown) {
    toast(fetchErrorMessage(e, 'Failed to update date'))
  } finally {
    savingDate.value = false
  }
}

async function removeWorkout() {
  if (deleting.value) return
  const ok = await askConfirm({
    title: 'Delete workout?',
    message: 'This cannot be undone.',
    confirmLabel: 'Delete',
    cancelLabel: 'Keep',
    danger: true
  })
  if (!ok) return
  deleting.value = true
  try {
    await $fetch(`/api/workouts/${id.value}`, { method: 'DELETE' })
    toast('Workout deleted')
    await navigateTo('/', { replace: true })
  } catch (e: unknown) {
    deleting.value = false
    toast(e instanceof Error ? e.message : 'Failed to delete workout')
  }
}
</script>

<style scoped>
.date-edit {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: inherit;
}
.date-edit span:first-child {
  font-size: 14px;
  color: var(--muted);
}
.date-edit-link {
  font-size: 12px;
  font-weight: 700;
  color: var(--brand2);
}
.date-edit:disabled {
  opacity: 0.6;
}
.saved-banner {
  display: inline-block;
  margin-top: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.15);
  color: var(--brand2);
  font-size: 12px;
  font-weight: 700;
}
.load-error {
  margin-top: 12px;
  font-size: 13px;
  color: #fbbf24;
}
.edit-hint {
  font-size: 12px;
  color: var(--dim);
  margin: -4px 0 12px;
}
.ex-item-btn {
  width: 100%;
  text-align: left;
  cursor: pointer;
  color: inherit;
  font: inherit;
}
.ex-item-btn + .ex-item-btn {
  margin-top: 8px;
}
.ex-item-btn:disabled {
  opacity: 0.6;
}
.ex-edit-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--brand2);
  flex-shrink: 0;
}
.btn-delete {
  width: 100%;
  margin-top: 12px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid rgba(239, 68, 68, 0.35);
  background: transparent;
  color: #f87171;
  font-size: 14px;
  font-weight: 600;
}
.btn-delete:disabled {
  opacity: 0.6;
}
.resume-btn {
  margin-top: 16px;
}
.home-btn {
  margin-top: 12px;
}
.snap-btn {
  margin-top: 4px;
}
</style>
