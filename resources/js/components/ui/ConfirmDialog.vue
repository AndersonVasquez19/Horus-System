<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  AlertDialogRoot,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from 'reka-ui';
import Button from './Button.vue';
import Input from './Input.vue';
import Textarea from './Textarea.vue';
import Label from './Label.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
    loading?: boolean;
    requireReason?: boolean;
    reasonLabel?: string;
    reasonPlaceholder?: string;
    reasonMinLength?: number;
    confirmText?: string;
    confirmTextLabel?: string;
  }>(),
  {
    confirmLabel: 'Confirmar',
    cancelLabel: 'Cancelar',
    destructive: false,
    loading: false,
    requireReason: false,
    reasonLabel: 'Motivo',
    reasonPlaceholder: 'Describe brevemente el motivo...',
    reasonMinLength: 5,
  }
);

const emit = defineEmits<{
  'update:open': [value: boolean];
  confirm: [reason: string];
}>();

const reason = ref('');
const typedConfirm = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      reason.value = '';
      typedConfirm.value = '';
    }
  }
);

const canConfirm = computed(() => {
  if (props.requireReason && reason.value.trim().length < props.reasonMinLength) return false;
  if (props.confirmText && typedConfirm.value.trim() !== props.confirmText) return false;
  return !props.loading;
});

const onConfirm = () => {
  if (!canConfirm.value) return;
  emit('confirm', reason.value.trim());
};
</script>

<template>
  <AlertDialogRoot :open="open" @update:open="emit('update:open', $event)">
    <AlertDialogPortal>
      <AlertDialogOverlay class="panel-overlay fixed inset-0 z-[80] bg-[#0f1b2d]/40 backdrop-blur-[1px]" />
      <AlertDialogContent
        class="fixed left-1/2 top-1/2 z-[80] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[14px] border border-border bg-card p-6 shadow-float focus:outline-none space-y-4"
      >
        <div>
          <AlertDialogTitle class="text-base font-semibold text-foreground">{{ title }}</AlertDialogTitle>
          <AlertDialogDescription class="text-sm text-muted-foreground mt-1.5 leading-relaxed">
            {{ description }}
          </AlertDialogDescription>
        </div>

        <div v-if="requireReason" class="space-y-1.5">
          <Label>{{ reasonLabel }} (mín. {{ reasonMinLength }} caracteres)</Label>
          <Textarea v-model="reason" :rows="3" :placeholder="reasonPlaceholder" />
        </div>

        <div v-if="confirmText" class="space-y-1.5">
          <Label>{{ confirmTextLabel || `Escribe "${confirmText}" para confirmar` }}</Label>
          <Input v-model="typedConfirm" :placeholder="confirmText" class="font-mono" />
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <AlertDialogCancel as-child>
            <Button variant="outline" :disabled="loading">{{ cancelLabel }}</Button>
          </AlertDialogCancel>
          <Button
            :variant="destructive ? 'destructive' : 'default'"
            :disabled="!canConfirm"
            @click="onConfirm"
          >
            {{ confirmLabel }}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
