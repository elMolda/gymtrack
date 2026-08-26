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
      <p v-if="exercises.length" class="edit-hint">Tap an exercise to edit or remove it</p>
      <div class="ex-list">
        <button
          v-for="(ex, i) in exercises"
          :key="i"
          type="button"
          class="ex-item ex-item-btn"
          :disabled="finishing"
          @click="editExercise(i)"
        >
          <div class="info">
            <p class="name">{{ ex.name }}</p>
            <p class="meta">
              <template v-if="ex.kind === 'cardio'">{{ formatExerciseMeta(ex) }}</template>
              <template v-else>{{ formatWeight(ex.weight, ex.weightUnit) }} · {{ formatExerciseMeta(ex) }}</template>
            </p>
          </div>
          <span class="ex-edit-label">Edit</span>
        </button>
      </div>

      <ExerciseEditor
        :open="editingIndex !== null"
        :exercise="editingIndex === null ? null : exercises[editingIndex] || null"
        :saving="finishing"
        @close="editingIndex = null"
        @save="saveEditedExercise"
        @remove="removeEditedExercise"
      />

      <button class="snap-btn" :disabled="finishing" @click="openCamera">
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
import type { WorkoutExercise } from '#shared/types'
import { formatExerciseMeta } from '#shared/types'
import { formatWeight } from '#shared/units'
import { activeWorkoutElapsedMs } from '~/composables/useActiveWorkout'

const { toast } = useToast()
const { askConfirm } = useAppDialog()
const { workout, load, clear, updateExercise, removeExercise } = useActiveWorkout()
const { setAppendWorkoutId } = useWorkoutTarget()

const timer = ref('00:00')
const finishing = ref(false)
const editingIndex = ref<number | null>(null)
let interval: ReturnType<typeof setInterval> | null = null

const exercises = computed(() => workout.value?.exercises || [])

function tick() {
  const active = workout.value
  if (!active) return
  const secs = Math.floor(activeWorkoutElapsedMs(active) / 1000)
  timer.value = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
}

onMounted(() => {
  const active = load()
  if (!active) {
    navigateTo('/')
    return
  }
  tick()
  interval = setInterval(tick, 1000)
})

onBeforeUnmount(() => {
  if (interval) clearInterval(interval)
})

function addManually() {
  setAppendWorkoutId(null)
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

async function editExercise(index: number) {
  if (finishing.value) return
  const ex = exercises.value[index]
  if (!ex) return
  editingIndex.value = index
}

function saveEditedExercise(patch: Partial<WorkoutExercise>) {
  if (editingIndex.value === null) return
  updateExercise(editingIndex.value, patch)
  editingIndex.value = null
  toast('Exercise updated')
}

async function removeEditedExercise() {
  if (editingIndex.value === null) return
  const index = editingIndex.value
  const name = exercises.value[index]?.name || 'this exercise'
  const ok = await askConfirm({
    title: 'Remove exercise?', message: `Remove “${name}” from this workout.`,
    confirmLabel: 'Remove', cancelLabel: 'Keep', danger: true
  })
  if (!ok) return
  removeExercise(index)
  editingIndex.value = null
  toast('Exercise removed')
}

function openCamera() {
  setAppendWorkoutId(null)
  navigateTo('/workout/camera?mode=equipment')
}

async function cancel() {
  if (finishing.value) return
  const resumed = Boolean((workout.value || load())?.persistedId)
  if (exercises.value.length) {
    const ok = await askConfirm({
      title: resumed ? 'Leave this workout?' : 'Cancel workout?',
      message: resumed
        ? 'New sets that aren’t saved yet will be lost. The workout already in your history stays as it was.'
        : 'Progress will be lost.',
      confirmLabel: resumed ? 'Leave' : 'Cancel workout',
      cancelLabel: 'Keep going',
      danger: true
    })
    if (!ok) return
  }
  clear()
  await navigateTo('/')
}

async function finish() {
  if (finishing.value) return
  const active = workout.value || load()
  if (!active || !active.exercises.length) {
    toast('Add at least one exercise first')
    return
  }

  const ok = await askConfirm({
    title: 'Finish workout?',
    message: 'If this is a mistake, you can resume or add exercises from the next screen.',
    confirmLabel: 'Finish',
    cancelLabel: 'Keep going'
  })
  if (!ok) return

  finishing.value = true
  const finishedAt = new Date().toISOString()
  const durationMs = activeWorkoutElapsedMs(active)
  // Never POST inline camera data-URLs — they can exceed Workers limits and reload the tab
  // mid-finish (active workout clears / home bounce, no summary).
  const payloadExercises = active.exercises.map((ex) => ({
    ...ex,
    photoUrl:
      typeof ex.photoUrl === 'string' && ex.photoUrl.startsWith('data:') ? null : ex.photoUrl
  }))

  try {
    const saved = active.persistedId
      ? (
          await $fetch<{ workout: { id: string } }>(`/api/workouts/${active.persistedId}`, {
            method: 'PATCH',
            body: {
              finish: {
                finishedAt,
                durationMs,
                exercises: payloadExercises
              }
            }
          })
        ).workout
      : (
          await $fetch<{ workout: { id: string } }>('/api/workouts', {
            method: 'POST',
            body: {
              startedAt: active.startedAt,
              finishedAt,
              durationMs,
              exercises: payloadExercises
            }
          })
        ).workout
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

<style scoped>
.edit-hint {
  font-size: 12px;
  color: var(--dim);
  margin: 0 0 12px;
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
</style>
