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

const props = defineProps<{
  open: boolean;
  title: string;
  description?: string;
  maxWidthClass?: string;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();
</script>

<template>
  <DialogRoot :open="props.open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-[#0f1b2d]/40 backdrop-blur-[1px]" />
      <DialogContent
        :class="[
          'fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-[14px] border border-border bg-card p-6 shadow-float focus:outline-none max-h-[90vh] overflow-y-auto',
          props.maxWidthClass || 'max-w-lg',
        ]"
      >
        <div class="flex items-start justify-between gap-4 mb-4">
          <div>
            <DialogTitle class="text-base font-semibold text-foreground">{{ props.title }}</DialogTitle>
            <DialogDescription v-if="props.description" class="text-sm text-muted-foreground mt-1">
              {{ props.description }}
            </DialogDescription>
          </div>
          <DialogClose
            class="rounded-[8px] p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
            aria-label="Cerrar"
          >
            <X class="h-4 w-4" />
          </DialogClose>
        </div>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
