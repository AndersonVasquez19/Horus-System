<script setup lang="ts">
import { computed } from 'vue';
import { cn } from '@/lib/utils';

const props = defineProps<{
  name: string;
  size?: 'sm' | 'md' | 'lg';
  class?: string;
}>();

const initials = computed(() => {
  const parts = props.name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
});

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'h-7 w-7 text-[11px]';
  if (props.size === 'lg') return 'h-11 w-11 text-sm';
  return 'h-8 w-8 text-xs';
});
</script>

<template>
  <span
    :class="cn(
      'inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary ring-1 ring-primary/15 select-none',
      sizeClass,
      props.class
    )"
    :aria-hidden="true"
  >
    {{ initials }}
  </span>
</template>
