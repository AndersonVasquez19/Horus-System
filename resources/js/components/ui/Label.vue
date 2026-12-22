<script setup lang="ts">
import { cn } from '@/lib/utils';

const props = defineProps<{ for?: string; class?: string }>();
</script>

<template>
  <label :for="props.for" :class="cn('text-xs font-medium text-foreground leading-none', props.class)">
    <slot />
  </label>
</template>
