<template>
  <div class="screen active">
    <div class="topbar" style="border-bottom:1px solid var(--border);padding-bottom:14px">
      <button class="btn-icon" :disabled="finishing" @click="cancel">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
      <div class="topbar-mid">
        <p class="sub">Active Workout</p>
        <p class="val">{{ timer }}</p>
      </div>
      <button class="finish-btn" :disabled="finishing || !exercises.length" @click="finish">
        {{ finishing ? 'Saving…' : 'Finish' }}
      </button>
    </div>

    <div class="scroll pad scroll-pad" style="padding-top:16px">
      <div class="ex-list">
        <div v-for="(ex, i) in exercises" :key="i" class="ex-item">
          <div class="info">
            <p class="name">{{ ex.name }}</p>
            <p class="meta">
              <template v-if="ex.kind === 'cardio'">{{ formatExerciseMeta(ex) }}</template>
              <template v-else>{{ formatWeight(ex.weight, ex.weightUnit) }} · {{ formatExerciseMeta(ex) }}</template>
            </p>
          </div>
          <span class="num">#{{ i + 1 }}</span>
        </div>
      </div>

      <button class="snap-btn" :disabled="finishing" @click="navigateTo('/workout/camera?mode=equipment')">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
        <span>Snap Equipment to Add Exercise</span>
      </button>
      <button class="manual-btn" type="button" :disabled="finishing" @click="addManually">
        Add exercise manually
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatExerciseMeta } from '#shared/types'
import { formatWeight } from '#shared/units'

const { toast } = useToast()
const { askConfirm } = useAppDialog()
const { workout, load, clear } = useActiveWorkout()

const timer = ref('00:00')
const finishing = ref(false)
let interval: ReturnType<typeof setInterval> | null = null

const exercises = computed(() => workout.value?.exercises || [])

onMounted(() => {
  const active = load()
  if (!active) {
    navigateTo('/')
    return
  }
  interval = setInterval(() => {
    const secs = Math.floor((Date.now() - new Date(active.startedAt).getTime()) / 1000)
    timer.value = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
  }, 1000)
})

onBeforeUnmount(() => {
  if (interval) clearInterval(interval)
})

function addManually() {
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

async function cancel() {
  if (finishing.value) return
  if (exercises.value.length) {
    const ok = await askConfirm({
      title: 'Cancel workout?',
      message: 'Progress will be lost.',
      confirmLabel: 'Cancel workout',
      cancelLabel: 'Keep going',
      danger: true
    })
    if (!ok) return
  }
  clear()
  navigateTo('/')
}

async function finish() {
  if (finishing.value) return
  const active = workout.value || load()
  if (!active || !active.exercises.length) {
    toast('Add at least one exercise first')
    return
  }

  finishing.value = true
  const finishedAt = new Date().toISOString()
  const durationMs = Date.now() - new Date(active.startedAt).getTime()
  // Never POST inline camera data-URLs — they can exceed Workers limits and reload the tab
  // mid-finish (active workout clears / home bounce, no summary).
  const exercises = active.exercises.map((ex) => ({
    ...ex,
    photoUrl:
      typeof ex.photoUrl === 'string' && ex.photoUrl.startsWith('data:') ? null : ex.photoUrl
  }))

  try {
    const { workout: saved } = await $fetch<{ workout: { id: string } }>('/api/workouts', {
      method: 'POST',
      body: {
        startedAt: active.startedAt,
        finishedAt,
        durationMs,
        exercises
      }
    })
    if (!saved?.id) {
      finishing.value = false
      toast('Workout saved but summary link was missing')
      return
    }
    // Navigate first so a failed transition does not strand an empty /workout reload on home
    await navigateTo({
      path: `/workout/summary/${saved.id}`,
      query: { saved: '1' },
      replace: true
    })
    clear()
    toast('Workout saved!')
  } catch (e: unknown) {
    finishing.value = false
    const err = e as { data?: { statusMessage?: string }; statusMessage?: string; message?: string }
    toast(err.data?.statusMessage || err.statusMessage || err.message || 'Failed to save workout')
  }
}
</script>
