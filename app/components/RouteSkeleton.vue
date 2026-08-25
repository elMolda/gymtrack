<template>
  <div class="skel-wrap" aria-hidden="true">
    <template v-if="variant === 'home'">
      <div class="skel skel-row" />
      <div class="skel skel-row" />
      <div class="skel skel-row" />
    </template>
    <template v-else-if="variant === 'insights'">
      <div class="skel skel-story" />
      <div class="ins-grid">
        <div class="skel skel-card" />
        <div class="skel skel-card" />
        <div class="skel skel-card" />
        <div class="skel skel-card" />
      </div>
      <div class="skel skel-chart" />
    </template>
    <template v-else>
      <div class="summary-grid">
        <div class="skel skel-card" />
        <div class="skel skel-card" />
        <div class="skel skel-card" />
      </div>
      <div class="skel skel-ex" />
      <div class="skel skel-ex" />
      <div class="skel skel-ex" />
    </template>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  variant: 'home' | 'insights' | 'summary'
}>()
</script>
