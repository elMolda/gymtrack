<template>
  <div class="screen active">
    <div class="topbar" style="flex-direction:column;align-items:stretch;gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
        <div>
          <h2 class="title">Your Progress</h2>
          <p class="subtitle">Specific signals — not generic copy</p>
        </div>
        <div class="unit-toggle" role="group" aria-label="Display unit">
          <button type="button" :class="{ active: displayUnit === 'kg' }" @click="changeUnit('kg')">kg</button>
          <button type="button" :class="{ active: displayUnit === 'lb' }" @click="changeUnit('lb')">lb</button>
        </div>
      </div>
    </div>

    <div class="scroll pad scroll-pad">
      <div v-if="pending && !data">
        <RouteSkeleton variant="insights" />
      </div>
      <div v-else-if="loadError" class="load-fail">
        <p>Couldn’t load insights.</p>
        <button type="button" class="btn btn-ghost" @click="refresh()">Try again</button>
      </div>
      <div v-else-if="!insights" class="empty-state">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
        <p>Complete at least 2 workouts to unlock insights</p>
      </div>

      <template v-else>
        <div class="story-card">
          <p class="story-tag">Your Story</p>
          <p class="story-headline">{{ insights.story.headline }}</p>
          <div v-if="insights.story.beats.length" class="beats">
            <div v-for="(beat, i) in insights.story.beats" :key="i" class="beat">
              <span class="beat-dot" :class="{ warn: beat.warn }" />
              <div>
                <p class="beat-label">{{ beat.label }}</p>
                <p class="beat-detail">{{ beat.detail }}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="ins-grid">
          <div class="ins-card">
            <p class="il">Workouts · last 7 days</p>
            <p class="iv">{{ insights.snapshot.workoutsLast7Days }}</p>
            <p
              class="ic"
              :class="{
                down: insights.snapshot.workoutsLast7Days < insights.snapshot.workoutsPrior7Days,
                muted: insights.snapshot.workoutsPrior7Days === 0 && insights.snapshot.workoutsLast7Days === 0
              }"
            >
              <template v-if="insights.snapshot.workoutsPrior7Days === 0">
                {{ insights.snapshot.workoutsLast7Days > 0 ? 'No sessions in the prior 7 days' : 'No recent sessions' }}
              </template>
              <template v-else>
                {{ insights.snapshot.workoutsLast7Days >= insights.snapshot.workoutsPrior7Days ? '↑' : '↓' }}
                from {{ insights.snapshot.workoutsPrior7Days }} in the prior 7 days
              </template>
            </p>
          </div>
          <div class="ins-card">
            <p class="il">Last session vs usual</p>
            <p class="iv">
              <template v-if="insights.snapshot.lastSessionVsUsualPct == null">—</template>
              <template v-else>
                {{ insights.snapshot.lastSessionVsUsualPct >= 0 ? '+' : '' }}{{ insights.snapshot.lastSessionVsUsualPct }}%
              </template>
            </p>
            <p class="ic muted">Usual = avg of your previous 4 sessions</p>
          </div>
          <div class="ins-card">
            <p class="il">Heaviest lift</p>
            <p class="iv" style="font-size:15px">
              {{ insights.snapshot.heaviestLift?.name || '—' }}
            </p>
            <p v-if="insights.snapshot.heaviestLift" class="ic muted">
              {{ formatWeight(insights.snapshot.heaviestLift.weight, insights.snapshot.heaviestLift.unit) }}
            </p>
          </div>
          <div class="ins-card">
            <p class="il">Strongest group lately</p>
            <p class="iv" style="font-size:15px">
              {{ insights.snapshot.strongestGroup?.label || '—' }}
            </p>
            <p v-if="insights.snapshot.strongestGroup" class="ic">Best recent gains</p>
          </div>
        </div>

        <div class="chart-card">
          <h4>Volume vs your baseline</h4>
          <p class="chart-sub">100% = your median session. Bars above/below show real change.</p>
          <div class="chart-bars">
            <div class="chart-baseline"><span>100%</span></div>
            <div v-for="(v, i) in insights.volumes" :key="i" class="chart-col">
              <div
                class="chart-bar"
                :class="{ below: v.relative < 100 }"
                :style="{ height: relativeBarHeight(v.relative) + '%' }"
                :title="`${v.relative}% of baseline`"
              />
              <span>{{ chartDayLabel(v.label) }}</span>
            </div>
          </div>
        </div>

        <p class="section-title">By muscle group</p>
        <div class="muscle-list">
          <div
            v-for="g in insights.muscleGroups"
            :key="g.id"
            class="muscle-card"
            :class="{ open: openGroups.has(g.id) }"
          >
            <button
              type="button"
              class="muscle-head"
              :aria-expanded="openGroups.has(g.id)"
              @click="toggleGroup(g.id)"
            >
              <div class="muscle-icon">{{ g.short }}</div>
              <div class="muscle-info">
                <p class="muscle-name">{{ g.label }}</p>
                <p class="muscle-meta">{{ g.meta }}</p>
              </div>
              <svg class="muscle-spark" viewBox="0 0 56 28" aria-hidden="true">
                <polyline :points="sparkPoints(g.spark)" />
              </svg>
              <span class="badge" :class="g.badge">{{ badgeText(g.badge) }}</span>
              <svg class="chev" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
            </button>
            <div class="muscle-body">
              <div v-for="ex in g.exercises" :key="ex.name" class="prog-item">
                <div class="pi-info">
                  <p class="pi-name">{{ ex.name }}</p>
                  <p class="pi-meta">{{ exerciseMeta(ex) }}</p>
                </div>
                <span class="badge" :class="ex.improved ? 'up' : 'stable'">
                  {{ ex.improved ? `↑ ${ex.changePct > 0 ? ex.changePct + '%' : 'Progress'}` : 'Stable' }}
                </span>
              </div>
              <p v-if="!g.exercises.length" class="muscle-empty">No exercise detail yet</p>
            </div>
          </div>
        </div>
      </template>
    </div>

    <BottomNav />
  </div>
</template>

<script setup lang="ts">
import type { InsightsExerciseProgress, InsightsPayload } from '#shared/types'
import { formatWeight, type WeightUnit } from '#shared/units'

const { user, setDisplayUnit } = useAppUser()
const { toast } = useToast()

const { data, pending, error: loadError, refresh } = await useLazyFetch<{ insights: InsightsPayload | null }>('/api/workouts/insights')
const insights = computed(() => data.value?.insights)
const displayUnit = computed(() => user.value?.displayWeightUnit || insights.value?.displayUnit || 'kg')

const openGroups = ref(new Set<string>())

function toggleGroup(id: string) {
  const next = new Set(openGroups.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  openGroups.value = next
}

function relativeBarHeight(relative: number) {
  return Math.min(92, Math.max(8, 50 + (relative - 100) * 0.7))
}

function chartDayLabel(label: string) {
  // "Aug 10" → "10" to keep axis readable
  const m = label.match(/(\d+)\s*$/)
  return m ? m[1]! : label
}

function sparkPoints(values: number[]) {
  if (!values.length) return ''
  const w = 56
  const h = 28
  const pad = 2
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(max - min, 1)
  if (values.length === 1) {
    const y = h - pad - ((values[0]! - min) / span) * (h - pad * 2)
    return `${pad},${y} ${w - pad},${y}`
  }
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2)
      const y = h - pad - ((v - min) / span) * (h - pad * 2)
      return `${x},${y}`
    })
    .join(' ')
}

function badgeText(badge: 'up' | 'stable' | 'quiet') {
  if (badge === 'up') return '↑ Progress'
  if (badge === 'quiet') return 'Quiet'
  return 'Stable'
}

function exerciseMeta(ex: InsightsExerciseProgress) {
  const unit = ex.metric === 'minutes' ? 'min' : ex.unit
  const pct = ex.changePct !== 0 ? ` · ${ex.changePct > 0 ? '+' : ''}${ex.changePct}%` : ''
  return `${ex.firstWeight} → ${ex.lastWeight} ${unit}${pct} · ${ex.sessions} session${ex.sessions === 1 ? '' : 's'}`
}

async function changeUnit(unit: WeightUnit) {
  if (unit === displayUnit.value) return
  try {
    await setDisplayUnit(unit)
    await refresh()
  } catch (e: unknown) {
    toast(e instanceof Error ? e.message : 'Could not update unit')
  }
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
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  background: var(--bg3);
}
.unit-toggle button.active {
  background: rgba(16, 185, 129, 0.18);
  color: var(--brand2);
}
</style>
