<template>
  <div class="screen active">
    <div class="topbar" style="flex-direction:column;align-items:stretch;gap:12px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
        <div>
          <h2 class="title">Your Progress</h2>
          <p class="subtitle">Your fitness story, told by the numbers</p>
        </div>
        <div class="unit-toggle" role="group" aria-label="Display unit">
          <button type="button" :class="{ active: displayUnit === 'kg' }" @click="changeUnit('kg')">kg</button>
          <button type="button" :class="{ active: displayUnit === 'lb' }" @click="changeUnit('lb')">lb</button>
        </div>
      </div>
    </div>

    <div class="scroll pad scroll-pad">
      <div v-if="!insights" class="empty-state">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
        <p>Complete at least 2 workouts to unlock insights</p>
      </div>

      <template v-else>
        <div class="story-card">
          <p class="story-tag">Your Story</p>
          <p>{{ insights.story }}</p>
        </div>

        <div class="ins-grid">
          <div class="ins-card">
            <p class="il">Total Volume</p>
            <p class="iv">{{ insights.totalVolume.toLocaleString() }} {{ insights.displayUnit }}</p>
            <p class="ic" :class="{ down: insights.volumeChangePct < 0 }">
              {{ insights.volumeChangePct >= 0 ? '↑' : '↓' }} {{ Math.abs(insights.volumeChangePct) }}% vs earlier
            </p>
          </div>
          <div class="ins-card">
            <p class="il">Avg. Workout</p>
            <p class="iv">{{ formatDuration(insights.avgDurationMs) }}</p>
          </div>
          <div class="ins-card">
            <p class="il">Strongest Lift</p>
            <p class="iv" style="font-size:15px">
              {{ insights.strongestLift ? `${insights.strongestLift.name} (${formatWeight(insights.strongestLift.weight, insights.strongestLift.unit)})` : '—' }}
            </p>
          </div>
          <div class="ins-card">
            <p class="il">Consistency</p>
            <p class="iv">{{ insights.workoutCount }} workouts</p>
          </div>
        </div>

        <div class="chart-card">
          <h4>Volume Over Time ({{ insights.displayUnit }})</h4>
          <div class="chart-bars">
            <div v-for="(v, i) in insights.volumes" :key="i" class="chart-col">
              <div class="chart-bar" :style="{ height: barHeight(v) + '%' }" />
              <span>W{{ i + 1 }}</span>
            </div>
          </div>
        </div>

        <div class="chart-card">
          <h4>Exercise Progression</h4>
          <div class="prog-list">
            <div v-for="p in insights.progression" :key="p.name" class="prog-item">
              <div class="pi-info">
                <p class="pi-name">{{ p.name }}</p>
                <p class="pi-meta">{{ p.firstWeight }} → {{ p.lastWeight }} {{ p.unit }} · {{ p.sessions }} sessions</p>
              </div>
              <span class="pi-badge" :class="{ stable: !p.improved }">{{ p.improved ? '↑ Progress' : 'Stable' }}</span>
            </div>
          </div>
        </div>
      </template>
    </div>

    <BottomNav />
  </div>
</template>

<script setup lang="ts">
import type { InsightsPayload } from '#shared/types'
import { formatDuration } from '#shared/types'
import { formatWeight, type WeightUnit } from '#shared/units'

const { user, setDisplayUnit } = useAppUser()
const { toast } = useToast()

const { data, refresh } = await useFetch<{ insights: InsightsPayload | null }>('/api/workouts/insights')
const insights = computed(() => data.value?.insights)
const displayUnit = computed(() => user.value?.displayWeightUnit || insights.value?.displayUnit || 'kg')

function barHeight(v: number) {
  const max = Math.max(...(insights.value?.volumes || [1]), 1)
  return Math.max((v / max) * 100, 4)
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
