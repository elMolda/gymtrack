<template>
  <div class="screen active">
    <div class="topbar">
      <div>
        <p style="font-size:12px;color:var(--muted)">Welcome back</p>
        <h2 style="font-size:18px;font-weight:700;margin-top:2px">{{ greeting }}</h2>
      </div>
      <button class="btn-icon" aria-label="Sign out" @click="logout">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
      </button>
    </div>

    <div class="scroll pad scroll-pad">
      <div class="stat-grid">
        <div class="stat-card">
          <p class="lbl">Total Workouts</p>
          <p class="val">{{ workouts.length }}</p>
        </div>
        <div class="stat-card">
          <p class="lbl">This Week</p>
          <p class="val">{{ thisWeek }}</p>
        </div>
      </div>

      <div class="cta-wrap">
        <button class="cta-card" @click="startWorkout">
          <div class="cta-row">
            <div>
              <p class="tag">Ready to lift?</p>
              <h3>Start Workout</h3>
              <p>Snap equipment, track sets &amp; reps</p>
            </div>
            <div class="cta-icon">
              <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            </div>
          </div>
        </button>
      </div>

      <p class="section-title">Recent</p>
      <div v-if="!workouts.length" style="text-align:center;color:var(--dim);font-size:14px;padding:32px 0">
        No workouts yet. Start your first one!
      </div>
      <div v-for="w in workouts.slice(0, 5)" :key="w.id" class="recent-item">
        <div>
          <p class="ri-date">{{ formatDate(w.finishedAt || w.startedAt) }}</p>
          <p class="ri-meta">{{ w.exerciseCount }} exercises · {{ formatDuration(w.durationMs || 0) }}</p>
        </div>
        <div style="text-align:right">
          <p class="ri-vol">{{ formatVolume(w.volumeKg) }}</p>
          <p class="ri-vlbl">volume</p>
        </div>
      </div>
    </div>

    <BottomNav />
  </div>
</template>

<script setup lang="ts">
import type { WorkoutSummary } from '#shared/types'
import { formatDuration } from '#shared/types'
import { formatWeight, fromKg, roundWeight } from '#shared/units'

const { user, refresh } = useAppUser()
const auth = useAuthClient()
const { toast } = useToast()

const { data, refresh: refreshWorkouts } = await useFetch<{ workouts: WorkoutSummary[] }>('/api/workouts')

const workouts = computed(() => data.value?.workouts || [])
const greeting = computed(() => user.value?.username || user.value?.email?.split('@')[0] || 'Athlete')
const thisWeek = computed(() => {
  const weekAgo = Date.now() - 7 * 86400000
  return workouts.value.filter((w) => new Date(w.finishedAt || w.startedAt).getTime() > weekAgo).length
})

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })
}

function formatVolume(volumeKg: number) {
  const unit = user.value?.displayWeightUnit || 'kg'
  return formatWeight(roundWeight(fromKg(volumeKg, unit), 0), unit, 0)
}

function startWorkout() {
  const session = {
    startedAt: new Date().toISOString(),
    exercises: [] as WorkoutSummary['exercises']
  }
  sessionStorage.setItem('gt_active_workout', JSON.stringify(session))
  navigateTo('/workout')
}

async function logout() {
  await auth.signOut()
  await refresh()
  toast('Signed out')
  await navigateTo('/auth/login')
}

onMounted(() => {
  refreshWorkouts()
})
</script>
