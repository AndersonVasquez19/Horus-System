<script setup lang="ts">
import { computed } from 'vue';
import {
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectPortal,
  SelectContent,
  SelectViewport,
  SelectItem,
  SelectItemText,
  SelectItemIndicator,
} from 'reka-ui';
import { Check, ChevronDown } from 'lucide-vue-next';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string | number;
  label: string;
  description?: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string | number | null;
    options: SelectOption[];
    placeholder?: string;
    disabled?: boolean;
    allowEmpty?: boolean;
    emptyLabel?: string;
    class?: string;
    id?: string;
  }>(),
  {
    modelValue: '',
    placeholder: 'Selecciona una opción',
    disabled: false,
    allowEmpty: false,
    emptyLabel: 'Todos',
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const EMPTY_TOKEN = '__EMPTY__';

const internalValue = computed(() => {
  if (props.modelValue === null || props.modelValue === undefined || props.modelValue === '') {
    return props.allowEmpty ? EMPTY_TOKEN : undefined;
  }
  return String(props.modelValue);
});

const onUpdate = (val: unknown) => {
  const str = val === null || val === undefined ? '' : String(val);
  emit('update:modelValue', str === EMPTY_TOKEN ? '' : str);
};
</script>

<template>
  <SelectRoot :model-value="internalValue" :disabled="disabled" @update:model-value="onUpdate">
    <SelectTrigger
      :id="id"
      :class="cn(
        'flex h-9 w-full items-center justify-between gap-2 rounded-[8px] border border-border-strong bg-card px-3 py-2 text-sm text-foreground shadow-card transition-colors hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-60 data-[placeholder]:text-muted-foreground cursor-pointer',
        props.class
      )"
    >
      <SelectValue :placeholder="placeholder" class="truncate text-left" />
      <ChevronDown class="h-4 w-4 shrink-0 text-muted-foreground" />
    </SelectTrigger>

    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="4"
        class="panel-popover z-[70] min-w-[var(--reka-select-trigger-width)] max-h-72 overflow-hidden rounded-[10px] border border-border bg-card shadow-float"
      >
        <SelectViewport class="p-1">
          <SelectItem
            v-if="allowEmpty"
            :value="EMPTY_TOKEN"
            class="relative flex cursor-pointer select-none items-center rounded-[6px] py-1.5 pl-8 pr-3 text-sm text-muted-foreground outline-none data-[highlighted]:bg-accent data-[highlighted]:text-foreground"
          >
            <SelectItemIndicator class="absolute left-2 flex h-4 w-4 items-center justify-center text-primary">
              <Check class="h-3.5 w-3.5" />
            </SelectItemIndicator>
            <SelectItemText>{{ emptyLabel }}</SelectItemText>
          </SelectItem>

          <SelectItem
            v-for="opt in options"
            :key="String(opt.value)"
            :value="String(opt.value)"
            :disabled="opt.disabled"
            class="relative flex cursor-pointer select-none flex-col rounded-[6px] py-1.5 pl-8 pr-3 text-sm text-foreground outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-accent"
          >
            <SelectItemIndicator class="absolute left-2 top-2 flex h-4 w-4 items-center justify-center text-primary">
              <Check class="h-3.5 w-3.5" />
            </SelectItemIndicator>
            <SelectItemText class="font-normal">{{ opt.label }}</SelectItemText>
            <span v-if="opt.description" class="text-[11px] text-muted-foreground leading-tight mt-0.5">
              {{ opt.description }}
            </span>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
