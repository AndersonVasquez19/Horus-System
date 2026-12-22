<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Toaster } from 'vue-sonner';
</script>

<template>
  <div class="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-foreground">
    <Toaster position="top-right" rich-colors />

    <aside class="hidden lg:flex lg:col-span-5 flex-col justify-between bg-sidebar border-r border-sidebar-border p-12">
      <Link href="/" class="flex items-center gap-3">
        <img src="/images/index/logos/logo-horus.png" alt="Horus Group" class="h-10 w-10 rounded-[8px] bg-white p-1 shadow-card object-contain" />
        <div>
          <span class="block text-base font-semibold text-foreground leading-tight">Horus Group</span>
          <span class="block text-xs text-muted-foreground">Panel académico administrativo</span>
        </div>
      </Link>

      <div class="space-y-4 max-w-md">
        <div class="h-1 w-12 bg-brand-gold rounded-full" aria-hidden="true" />
        <h2 class="text-2xl font-semibold tracking-tight text-foreground">
          La oficina académica leída de un vistazo.
        </h2>
        <p class="text-sm text-muted-foreground leading-relaxed">
          Gestiona estudiantes, cursos, convocatorias, matrículas, pagos verificables, certificados y el Libro de Reclamaciones desde un solo lugar.
        </p>
      </div>

      <p class="text-xs text-subtle-foreground">Horus Group SRL · Cajamarca, Perú</p>
    </aside>

    <main class="lg:col-span-7 flex flex-col items-center justify-center p-6 sm:p-10">
      <div class="w-full max-w-md space-y-6">
        <div class="lg:hidden flex items-center gap-3">
          <img src="/images/index/logos/logo-horus.png" alt="Horus Group" class="h-9 w-9 rounded-[8px] bg-white p-1 shadow-card object-contain" />
          <span class="text-sm font-semibold text-foreground">Horus Group · Acceso</span>
        </div>
        <div class="rounded-[14px] border border-border bg-card p-7 shadow-card">
          <slot />
        </div>
      </div>
    </main>
  </div>
</template>
