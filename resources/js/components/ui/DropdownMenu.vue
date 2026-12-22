<script setup lang="ts">
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from 'reka-ui';
import type { Component } from 'vue';

export interface MenuItem {
  label: string;
  icon?: Component;
  href?: string;
  destructive?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect?: () => void;
}

withDefaults(
  defineProps<{
    items: MenuItem[];
    align?: 'start' | 'center' | 'end';
    label?: string;
  }>(),
  { align: 'end' }
);
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <slot />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        :align="align"
        :side-offset="6"
        class="panel-popover z-[70] min-w-44 overflow-hidden rounded-[10px] border border-border bg-card p-1 shadow-float"
      >
        <DropdownMenuLabel v-if="label" class="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
          {{ label }}
        </DropdownMenuLabel>
        <template v-for="(item, idx) in items" :key="`${item.label}-${idx}`">
          <DropdownMenuSeparator v-if="item.separatorBefore" class="my-1 h-px bg-border" />
          <DropdownMenuItem
            v-if="item.href"
            as-child
            :disabled="item.disabled"
          >
            <a
              :href="item.href"
              :class="[
                'flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-accent',
                item.destructive ? 'text-danger-fg data-[highlighted]:bg-danger-bg' : 'text-foreground',
              ]"
            >
              <component :is="item.icon" v-if="item.icon" class="h-4 w-4 shrink-0 opacity-75" />
              <span>{{ item.label }}</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem
            v-else
            :disabled="item.disabled"
            :class="[
              'flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-accent',
              item.destructive ? 'text-danger-fg data-[highlighted]:bg-danger-bg' : 'text-foreground',
            ]"
            @select="item.onSelect?.()"
          >
            <component :is="item.icon" v-if="item.icon" class="h-4 w-4 shrink-0 opacity-75" />
            <span>{{ item.label }}</span>
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
