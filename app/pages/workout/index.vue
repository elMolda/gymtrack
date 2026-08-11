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
import { formatExerciseMeta, resolveExerciseKind } from '#shared/types'
import { formatWeight, type WeightUnit } from '#shared/units'

const { toast } = useToast()
const { askConfirm, askPrompt, askActions } = useAppDialog()
const { workout, load, clear, updateExercise, removeExercise } = useActiveWorkout()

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

async function editExercise(index: number) {
  if (finishing.value) return
  const ex = exercises.value[index]
  if (!ex) return

  if (ex.kind === 'cardio') {
    const action = await askActions({
      title: ex.name,
      message: 'What do you want to change?',
      actions: [
        { id: 'name', label: 'Edit name' },
        { id: 'time', label: 'Edit time' },
        { id: 'level', label: 'Edit level' },
        { id: 'remove', label: 'Remove exercise', danger: true }
      ]
    })
    if (!action) return

    if (action === 'remove') {
      await confirmRemove(index, ex.name)
      return
    }

    if (action === 'name') {
      const next = await askPrompt({
        title: 'Exercise name',
        value: ex.name,
        inputLabel: 'Name',
        confirmLabel: 'Save'
      })
      if (next === null || !next.trim()) return
      const name = next.trim()
      updateExercise(index, { name, kind: resolveExerciseKind(name) })
      toast('Exercise updated')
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
      updateExercise(index, { durationSec: Math.round(m * 60) })
      toast('Exercise updated')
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
      updateExercise(index, { level: lvl })
      toast('Exercise updated')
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
      { id: 'sets', label: 'Edit sets / reps' },
      { id: 'remove', label: 'Remove exercise', danger: true }
    ]
  })
  if (!action) return

  if (action === 'remove') {
    await confirmRemove(index, ex.name)
    return
  }

  if (action === 'name') {
    const next = await askPrompt({
      title: 'Exercise name',
      value: ex.name,
      inputLabel: 'Name',
      confirmLabel: 'Save'
    })
    if (next === null || !next.trim()) return
    const name = next.trim()
    updateExercise(index, { name, kind: resolveExerciseKind(name) })
    toast('Exercise updated')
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
    updateExercise(index, { weight: w })
    toast('Exercise updated')
    return
  }

  if (action === 'unit') {
    const ok = await askConfirm({
      title: `Use ${otherUnit}?`,
      message: `Keep ${ex.weight} and change the unit from ${ex.weightUnit} to ${otherUnit}. The number is not converted.`,
      confirmLabel: `Switch to ${otherUnit}`,
      cancelLabel: 'Cancel'
    })
    if (!ok) return
    updateExercise(index, { weightUnit: otherUnit })
    toast('Exercise updated')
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
    updateExercise(index, {
      sets: reps.map((r, i) => ({ reps: r, sortOrder: i }))
    })
    toast('Exercise updated')
  }
}

async function confirmRemove(index: number, name: string) {
  const ok = await askConfirm({
    title: 'Remove exercise?',
    message: `Remove “${name}” from this workout.`,
    confirmLabel: 'Remove',
    cancelLabel: 'Keep',
    danger: true
  })
  if (!ok) return
  removeExercise(index)
  toast('Exercise removed')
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
  const payloadExercises = active.exercises.map((ex) => ({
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
        exercises: payloadExercises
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
