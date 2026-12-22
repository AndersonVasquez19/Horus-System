<script setup lang="ts">
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui';
import { X } from 'lucide-vue-next';
import { cn } from '@/lib/utils';

withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    side?: 'right' | 'left';
    widthClass?: string;
  }>(),
  {
    side: 'right',
    widthClass: 'max-w-lg',
  }
);

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="panel-overlay fixed inset-0 z-50 bg-[#0f1b2d]/35 backdrop-blur-[1px]" />
      <DialogContent
        :class="cn(
          'fixed top-0 bottom-0 z-50 flex w-[calc(100%-1.5rem)] flex-col bg-card shadow-float focus:outline-none',
          side === 'right' ? 'panel-sheet-right right-0 border-l border-border' : 'panel-sheet-left left-0 border-r border-border',
          widthClass
        )"
      >
        <div class="flex items-start justify-between gap-4 border-b border-border px-6 py-4 shrink-0">
          <div class="min-w-0">
            <DialogTitle class="text-base font-semibold text-foreground">{{ title }}</DialogTitle>
            <DialogDescription v-if="description" class="text-xs text-muted-foreground mt-0.5">
              {{ description }}
            </DialogDescription>
          </div>
          <DialogClose
            class="rounded-[8px] p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer shrink-0"
            aria-label="Cerrar panel"
          >
            <X class="h-4 w-4" />
          </DialogClose>
        </div>

        <div class="panel-scroll flex-1 overflow-y-auto px-6 py-5">
          <slot />
        </div>

        <div v-if="$slots.footer" class="border-t border-border bg-muted/40 px-6 py-3.5 shrink-0 flex items-center justify-end gap-2">
          <slot name="footer" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
