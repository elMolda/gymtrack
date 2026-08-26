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
      <div v-if="pending && !data" class="stat-grid" aria-hidden="true">
        <div class="skel skel-stat" />
        <div class="skel skel-stat" />
      </div>
      <div v-else class="stat-grid">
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
      <div v-if="pending && !data">
        <RouteSkeleton variant="home" />
      </div>
      <div v-else-if="loadError" class="load-fail">
        <p>Couldn’t load your workouts.</p>
        <button type="button" class="btn btn-ghost" @click="refreshWorkouts()">Try again</button>
      </div>
      <div v-else-if="!workouts.length" style="text-align:center;color:var(--dim);font-size:14px;padding:32px 0">
        No workouts yet. Start your first one!
      </div>
      <template v-else>
        <div
          v-for="w in workouts.slice(0, 5)"
          :key="w.id"
          class="recent-item"
        >
        <NuxtLink :to="`/workout/summary/${w.id}`" prefetch class="recent-main">
          <div>
            <p class="ri-date">{{ formatDate(w.finishedAt || w.startedAt) }}</p>
            <p class="ri-meta">{{ w.exerciseCount }} exercises · {{ formatDuration(w.durationMs || 0) }}</p>
          </div>
          <div style="text-align:right">
            <p class="ri-vol">{{ formatVolume(w.volumeKg) }}</p>
            <p class="ri-vlbl">volume</p>
          </div>
        </NuxtLink>
        <button
          type="button"
          class="recent-del"
          aria-label="Delete workout"
          :disabled="deletingId === w.id"
          @click="removeWorkout(w.id)"
        >
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
        </div>
      </template>
    </div>

    <BottomNav />
  </div>
</template>

<script setup lang="ts">
import type { WorkoutListItem, WorkoutSummary } from '#shared/types'
import { formatDuration } from '#shared/types'
import { formatWeight, fromKg, roundWeight } from '#shared/units'

const { user, refresh } = useAppUser()
const auth = useAuthClient()
const { toast } = useToast()
const { askConfirm } = useAppDialog()

const {
  data,
  pending,
  error: loadError,
  refresh: refreshWorkouts
} = await useLazyFetch<{ workouts: WorkoutListItem[] }>('/api/workouts')
const deletingId = ref<string | null>(null)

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
  sessionStorage.removeItem('gt_append_workout_id')
  navigateTo('/workout')
}

async function removeWorkout(id: string) {
  if (deletingId.value) return
  const ok = await askConfirm({
    title: 'Delete workout?',
    message: 'This cannot be undone.',
    confirmLabel: 'Delete',
    cancelLabel: 'Keep',
    danger: true
  })
  if (!ok) return
  deletingId.value = id
  const previous = data.value
  data.value = { workouts: workouts.value.filter((w) => w.id !== id) }
  try {
    await $fetch(`/api/workouts/${id}`, { method: 'DELETE' })
    toast('Workout deleted')
  } catch (e: unknown) {
    data.value = previous
    toast(e instanceof Error ? e.message : 'Failed to delete workout')
  } finally {
    deletingId.value = null
  }
}

async function logout() {
  await auth.signOut()
  await refresh()
  toast('Signed out')
  await navigateTo('/auth/login')
}

</script>
