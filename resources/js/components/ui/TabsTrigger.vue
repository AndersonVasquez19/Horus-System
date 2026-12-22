<script setup lang="ts">
import { TabsTrigger } from 'reka-ui';
import { cn } from '@/lib/utils';

const props = defineProps<{
  value: string;
  disabled?: boolean;
  class?: string;
}>();
</script>

<template>
  <TabsTrigger
    :value="value"
    :disabled="disabled"
    :class="cn(
      'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium transition-all cursor-pointer disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-card hover:text-foreground',
      props.class
    )"
  >
    <slot />
  </TabsTrigger>
</template>
