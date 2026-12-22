<script setup lang="ts">
import { computed } from 'vue';
import { ProgressRoot, ProgressIndicator } from 'reka-ui';
import { cn } from '@/lib/utils';

const props = withDefaults(
  defineProps<{
    value: number;
    max?: number;
    tone?: 'primary' | 'success' | 'warning' | 'danger';
    class?: string;
  }>(),
  { max: 100, tone: 'primary' }
);

const pct = computed(() => {
  if (props.max <= 0) return 0;
  return Math.max(0, Math.min(100, (props.value / props.max) * 100));
});

const barClass = computed(() => {
  if (props.tone === 'success') return 'bg-success-solid';
  if (props.tone === 'warning') return 'bg-warning-solid';
  if (props.tone === 'danger') return 'bg-danger-solid';
  return 'bg-primary';
});
</script>

<template>
  <ProgressRoot
    :model-value="pct"
    :class="cn('relative h-2 w-full overflow-hidden rounded-full bg-muted', props.class)"
  >
    <ProgressIndicator
      :class="cn('h-full w-full transition-transform duration-300 ease-out rounded-full', barClass)"
      :style="{ transform: `translateX(-${100 - pct}%)` }"
    />
  </ProgressRoot>
</template>
