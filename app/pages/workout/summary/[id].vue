<template>
  <div class="screen active">
    <div class="scroll pad pad-top pad-bot">
      <div class="summary-hero">
        <div class="summary-icon">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        </div>
        <h2 class="title" style="font-size:26px">Workout Complete!</h2>
        <p class="subtitle">{{ dateLabel }}</p>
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
            <p class="meta">{{ formatWeight(ex.weight, ex.weightUnit) }} · {{ ex.sets.length }}× ({{ ex.sets.map(s => s.reps).join(', ') }})</p>
          </div>
        </div>
      </div>

      <button class="btn btn-brand" @click="navigateTo('/')">Back to Home</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WorkoutSummary } from '#shared/types'
import { formatDuration } from '#shared/types'
import { formatWeight, fromKg, roundWeight, type WeightUnit } from '#shared/units'

const route = useRoute()
const { user } = useAppUser()
const id = computed(() => String(route.params.id))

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
</script>
