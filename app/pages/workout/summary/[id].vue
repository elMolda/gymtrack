<template>
  <div class="screen active">
    <div class="scroll pad pad-top pad-bot">
      <div class="summary-hero">
        <div class="summary-icon">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        </div>
        <h2 class="title" style="font-size:26px">Workout Complete!</h2>
        <button
          type="button"
          class="date-edit"
          :disabled="savingDate"
          @click="editDate"
        >
          <span>{{ dateLabel }}</span>
          <span class="date-edit-link">{{ savingDate ? 'Saving…' : 'Edit date' }}</span>
        </button>
        <p v-if="justSaved" class="saved-banner">Saved to your history</p>
      </div>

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
      <div style="margin-bottom:24px">
        <div v-for="ex in workout?.exercises || []" :key="ex.id || ex.name" class="ex-item">
          <div class="info">
            <p class="name">{{ ex.name }}</p>
            <p class="meta">
              <template v-if="ex.kind === 'cardio'">{{ formatExerciseMeta(ex) }}</template>
              <template v-else>
                {{ formatWeight(ex.weight, ex.weightUnit) }} · {{ ex.sets.length }}× ({{ ex.sets.map(s => s.reps).join(', ') }})
              </template>
            </p>
          </div>
        </div>
      </div>

      <button class="btn btn-brand" @click="navigateTo('/')">Back to Home</button>
      <button class="btn-delete" type="button" :disabled="deleting" @click="removeWorkout">
        {{ deleting ? 'Deleting…' : 'Delete this workout' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WorkoutSummary } from '#shared/types'
import { formatDuration, formatExerciseMeta } from '#shared/types'
import { formatWeight, fromKg, roundWeight, type WeightUnit } from '#shared/units'
import { fetchErrorMessage } from '~/utils/image'

const route = useRoute()
const { user } = useAppUser()
const { toast } = useToast()
const { askConfirm, askPrompt } = useAppDialog()
const id = computed(() => String(route.params.id))
const justSaved = computed(() => route.query.saved === '1')
const deleting = ref(false)
const savingDate = ref(false)

const { data, refresh } = await useFetch<{ workout: WorkoutSummary }>(() => `/api/workouts/${id.value}`)
const workout = computed(() => data.value?.workout)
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
    await refresh()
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
</style>
