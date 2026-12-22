<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import type { Component } from 'vue';
import { cn } from '@/lib/utils';

const props = defineProps<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: Component;
  href?: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
  class?: string;
}>();

const iconBg = {
  default: 'bg-muted text-muted-foreground',
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-bg text-success-fg',
  warning: 'bg-warning-bg text-warning-fg',
  danger: 'bg-danger-bg text-danger-fg',
};
</script>

<template>
  <component
    :is="href ? Link : 'div'"
    :href="href"
    :class="cn(
      'block rounded-[12px] border border-border bg-card p-5 shadow-card transition-all',
      href ? 'hover:border-border-strong hover:shadow-float/40 cursor-pointer group' : '',
      props.class
    )"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-medium text-muted-foreground">{{ label }}</p>
        <p class="mt-2 text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em] text-foreground tabular leading-tight">
          {{ value }}
        </p>
        <p v-if="hint" class="mt-1.5 text-xs text-subtle-foreground tabular">{{ hint }}</p>
      </div>
      <div
        v-if="icon"
        :class="cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] transition-colors', iconBg[tone || 'default'])"
      >
        <component :is="icon" class="h-4 w-4" />
      </div>
    </div>
  </component>
</template>
