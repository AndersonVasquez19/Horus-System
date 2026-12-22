<template>
  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
    <div class="lg:col-span-8 min-w-0 space-y-6">
      <slot />
    </div>
    <aside class="lg:col-span-4 min-w-0 space-y-4 lg:sticky lg:top-20">
      <slot name="aside" />
    </aside>
  </div>
</template>
