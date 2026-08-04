<template>
  <div class="screen active">
    <div class="scroll pad pad-top pad-bot">
      <div class="summary-hero">
        <div class="summary-icon">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        </div>
        <h2 class="title" style="font-size:26px">Workout Complete!</h2>
        <p class="subtitle">{{ dateLabel }}</p>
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

const route = useRoute()
const { user } = useAppUser()
const { toast } = useToast()
const { askConfirm } = useAppDialog()
const id = computed(() => String(route.params.id))
const justSaved = computed(() => route.query.saved === '1')
const deleting = ref(false)

const { data } = await useFetch<{ workout: WorkoutSummary }>(() => `/api/workouts/${id.value}`)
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
