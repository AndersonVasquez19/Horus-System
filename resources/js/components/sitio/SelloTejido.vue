<script setup lang="ts">
const props = withDefaults(defineProps<{ color?: 'gold' | 'ink'; size?: number }>(), {
  color: 'gold',
  size: 28,
});
</script>

<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="0 0 24 24"
    fill="none"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <path
      d="M11 2h2v2h2v2h2v2h2v2h2v4h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3v-4h2V8h2V6h2V4h2V2Z"
      :fill="props.color === 'gold' ? '#C9A961' : '#0A2540'"
    />
    <path
      d="M11 7h2v2h2v2h2v2h-2v2h-2v2h-2v-2H9v-2H7v-2h2V9h2V7Z"
      :fill="props.color === 'gold' ? '#0A2540' : '#FFFFFF'"
    />
    <rect x="11" y="11" width="2" height="2" :fill="props.color === 'gold' ? '#C9A961' : '#0A2540'" />
  </svg>
</template>
