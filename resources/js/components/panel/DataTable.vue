<script setup lang="ts" generic="T extends Record<string, any>">
import { computed, ref } from 'vue';
import {
  FlexRender,
  getCoreRowModel,
  getSortedRowModel,
  useVueTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/vue-table';
import { ArrowUpDown, ArrowUp, ArrowDown, Rows3, Rows2 } from 'lucide-vue-next';
import Tooltip from '@/components/ui/Tooltip.vue';
import EmptyState from './EmptyState.vue';
import Paginacion from './Paginacion.vue';
import type { Paginacion as PagType } from '@/types';

const props = withDefaults(
  defineProps<{
    data: T[];
    columns: ColumnDef<T, unknown>[];
    paginacion?: PagType<T>;
    emptyTitle?: string;
    emptyDescription?: string;
    showDensityToggle?: boolean;
  }>(),
  {
    emptyTitle: 'Sin resultados',
    emptyDescription: 'No encontramos registros que coincidan con tu vista actual.',
    showDensityToggle: true,
  }
);

const sorting = ref<SortingState>([]);
const compact = ref(false);

const table = useVueTable({
  get data() {
    return props.data;
  },
  get columns() {
    return props.columns;
  },
  state: {
    get sorting() {
      return sorting.value;
    },
  },
  onSortingChange: (updater) => {
    sorting.value = typeof updater === 'function' ? updater(sorting.value) : updater;
  },
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
});

const rows = computed(() => table.getRowModel().rows);

const isRight = (meta: unknown): boolean =>
  typeof meta === 'object' && meta !== null && (meta as { align?: string }).align === 'right';
</script>

<template>
  <div class="rounded-[12px] border border-border bg-card shadow-card overflow-hidden">
    <div v-if="$slots.toolbar || showDensityToggle" class="flex flex-col">
      <slot name="toolbar" />
      <div v-if="showDensityToggle && rows.length > 0" class="flex items-center justify-between border-b border-border/70 bg-card px-4 py-1.5 text-[11px] text-subtle-foreground">
        <span class="tabular">
          <template v-if="paginacion">{{ paginacion.total }} registro{{ paginacion.total === 1 ? '' : 's' }}</template>
          <template v-else>{{ rows.length }} registro{{ rows.length === 1 ? '' : 's' }}</template>
        </span>
        <Tooltip :text="compact ? 'Vista cómoda' : 'Vista compacta'" side="left">
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
            @click="compact = !compact"
          >
            <Rows2 v-if="compact" class="h-3.5 w-3.5" />
            <Rows3 v-else class="h-3.5 w-3.5" />
            <span>{{ compact ? 'Compacta' : 'Cómoda' }}</span>
          </button>
        </Tooltip>
      </div>
    </div>

    <div class="overflow-x-auto panel-scroll">
      <table class="w-full text-sm">
        <thead class="sticky top-0 z-10 border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
          <tr v-for="hg in table.getHeaderGroups()" :key="hg.id">
            <th
              v-for="header in hg.headers"
              :key="header.id"
              :class="[
                'px-4 font-medium whitespace-nowrap',
                compact ? 'py-2' : 'py-3',
                header.column.getCanSort() ? 'cursor-pointer select-none hover:text-foreground' : '',
                isRight(header.column.columnDef.meta) ? 'text-right' : '',
              ]"
              @click="header.column.getToggleSortingHandler()?.($event)"
            >
              <div
                v-if="!header.isPlaceholder"
                :class="[
                  'inline-flex items-center gap-1.5',
                  isRight(header.column.columnDef.meta) ? 'justify-end w-full' : '',
                ]"
              >
                <FlexRender :render="header.column.columnDef.header" :props="header.getContext()" />
                <template v-if="header.column.getCanSort()">
                  <ArrowUp v-if="header.column.getIsSorted() === 'asc'" class="h-3 w-3 text-primary" />
                  <ArrowDown v-else-if="header.column.getIsSorted() === 'desc'" class="h-3 w-3 text-primary" />
                  <ArrowUpDown v-else class="h-3 w-3 opacity-35" />
                </template>
              </div>
            </th>
          </tr>
        </thead>

        <tbody v-if="rows.length > 0" class="divide-y divide-border/80">
          <tr
            v-for="row in rows"
            :key="row.id"
            :class="[
              'transition-colors hover:bg-accent/45',
              compact ? 'h-11' : 'h-14',
            ]"
          >
            <td
              v-for="cell in row.getVisibleCells()"
              :key="cell.id"
              :class="[
                'px-4 align-middle',
                compact ? 'py-1.5' : 'py-2.5',
                isRight(cell.column.columnDef.meta) ? 'text-right' : '',
              ]"
            >
              <slot :name="`cell-${cell.column.id}`" :row="row.original" :value="cell.getValue()">
                <FlexRender :render="cell.column.columnDef.cell" :props="cell.getContext()" />
              </slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <EmptyState v-if="rows.length === 0" :title="emptyTitle" :description="emptyDescription">
      <slot name="empty-actions" />
    </EmptyState>

    <div v-if="paginacion && paginacion.last_page > 1" class="border-t border-border/70 px-4 py-3 bg-muted/20">
      <Paginacion :paginacion="paginacion" />
    </div>
  </div>
</template>
