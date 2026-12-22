<script setup lang="ts">
import { TabsList } from 'reka-ui';
import { cn } from '@/lib/utils';

const props = defineProps<{ class?: string }>();
</script>

<template>
  <TabsList
    :class="cn(
      'inline-flex h-10 items-center gap-1 rounded-[10px] bg-muted p-1 text-muted-foreground border border-border/70 max-w-full overflow-x-auto',
      props.class
    )"
  >
    <slot />
  </TabsList>
</template>
