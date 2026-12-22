<script setup lang="ts">
import { ref } from 'vue';
import { Link, usePage } from '@inertiajs/vue3';
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogClose, DialogTitle } from 'reka-ui';
import { Menu, X, ChevronDown, MapPin, Phone, Mail, Clock } from 'lucide-vue-next';
import { Toaster } from 'vue-sonner';
import FranjaManta from '@/components/sitio/FranjaManta.vue';
import { enlaceWhatsapp } from '@/lib/formato';
import type { SharedProps } from '@/types';

const page = usePage<SharedProps>();
const mobileOpen = ref(false);
const eduOpen = ref(false);

const navLinks = [
  { label: 'Inicio', href: '/' },
  { label: 'Quiénes somos', href: '/quienes-somos' },
  { label: 'Galería', href: '/galeria' },
  { label: 'Contactos', href: '/contactos' },
];

const eduLinks = [
  { label: 'Cursos vigentes', href: '/educacion/cursos' },
  { label: 'Capacitaciones', href: '/educacion/capacitaciones' },
  { label: 'Asesoramiento', href: '/educacion/asesoramiento' },
];

const esActivo = (href: string) => {
  if (href === '/') return page.url === '/';
  return page.url.startsWith(href);
};
</script>

<template>
  <div class="min-h-screen flex flex-col bg-white text-[#0A2540]">
    <Toaster position="top-right" rich-colors />

    <header class="sticky top-0 z-40 bg-[#0A1929] text-white">
      <div class="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" class="flex items-center gap-3 shrink-0">
          <img
            src="/images/index/logos/logo-horus.png"
            alt="Horus Group SRL"
            class="h-10 w-10 rounded-[4px] bg-white object-contain p-0.5"
          />
          <div class="leading-tight">
            <span class="block font-heading text-base font-extrabold tracking-tight text-white">Horus Group</span>
            <span class="block text-[11px] font-medium tracking-wider text-[#C9A961] uppercase">Formación profesional</span>
          </div>
        </Link>

        <nav class="hidden lg:flex items-center gap-7" aria-label="Navegación principal">
          <Link
            href="/"
            :class="[
              'relative py-1 text-[14.5px] font-medium transition-colors',
              esActivo('/') ? 'text-white after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:bg-[#C9A961]' : 'text-[#BFCBDA] hover:text-white',
            ]"
          >
            Inicio
          </Link>

          <div class="relative" @mouseenter="eduOpen = true" @mouseleave="eduOpen = false">
            <button
              type="button"
              class="flex items-center gap-1 py-1 text-[14.5px] font-medium text-[#BFCBDA] hover:text-white cursor-pointer"
              @click="eduOpen = !eduOpen"
            >
              Educación
              <ChevronDown class="h-4 w-4 transition-transform" :class="{ 'rotate-180': eduOpen }" />
            </button>
            <div
              v-show="eduOpen"
              class="absolute left-0 top-full pt-2 w-56"
            >
              <div class="rounded-[6px] border border-white/15 bg-[#0A1929] p-1.5 shadow-xl">
                <Link
                  v-for="item in eduLinks"
                  :key="item.href"
                  :href="item.href"
                  class="block rounded-[4px] px-3 py-2 text-sm text-[#BFCBDA] hover:bg-white/10 hover:text-white"
                  @click="eduOpen = false"
                >
                  {{ item.label }}
                </Link>
              </div>
            </div>
          </div>

          <Link
            v-for="link in navLinks.slice(1)"
            :key="link.href"
            :href="link.href"
            :class="[
              'relative py-1 text-[14.5px] font-medium transition-colors',
              esActivo(link.href) ? 'text-white after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:bg-[#C9A961]' : 'text-[#BFCBDA] hover:text-white',
            ]"
          >
            {{ link.label }}
          </Link>
        </nav>

        <div class="hidden lg:flex items-center gap-3">
          <Link
            href="/legales/libro-reclamaciones"
            class="rounded-[6px] border border-[#C9A961] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C9A961] hover:text-[#0A1929]"
          >
            Libro de Reclamaciones
          </Link>
          <Link
            href="/login"
            class="rounded-[6px] border border-white/25 px-3.5 py-2 text-xs font-semibold text-[#BFCBDA] hover:border-white hover:text-white"
          >
            Acceder
          </Link>
        </div>

        <button
          type="button"
          class="lg:hidden flex h-11 w-11 items-center justify-center rounded-[6px] border border-white/25 text-white cursor-pointer"
          aria-label="Abrir menú"
          @click="mobileOpen = true"
        >
          <Menu class="h-5 w-5" />
        </button>
      </div>
      <div class="listas-fina" />
    </header>

    <DialogRoot v-model:open="mobileOpen">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-[#0A1929]/60" />
        <DialogContent class="fixed right-0 top-0 bottom-0 z-50 w-72 bg-[#0A1929] p-6 text-white shadow-2xl flex flex-col">
          <div class="flex items-center justify-between mb-6">
            <DialogTitle class="font-heading text-base font-bold">Menú</DialogTitle>
            <DialogClose class="h-10 w-10 flex items-center justify-center rounded-[6px] border border-white/20 cursor-pointer" aria-label="Cerrar menú">
              <X class="h-5 w-5" />
            </DialogClose>
          </div>
          <div class="flex flex-col gap-1 flex-1">
            <Link
              v-for="link in navLinks"
              :key="link.href"
              :href="link.href"
              :class="[
                'rounded-[4px] px-3 py-3 text-sm font-medium',
                esActivo(link.href) ? 'bg-white/10 text-[#C9A961]' : 'text-[#BFCBDA]',
              ]"
              @click="mobileOpen = false"
            >
              {{ link.label }}
            </Link>
            <div class="mt-3 pt-3 border-t border-white/15">
              <span class="px-3 text-[11px] font-bold uppercase tracking-widest text-[#C9A961]">Educación</span>
              <Link
                v-for="item in eduLinks"
                :key="item.href"
                :href="item.href"
                class="block rounded-[4px] px-3 py-2.5 text-sm text-[#BFCBDA]"
                @click="mobileOpen = false"
              >
                {{ item.label }}
              </Link>
            </div>
            <div class="mt-auto pt-4 flex flex-col gap-2">
              <Link
                href="/legales/libro-reclamaciones"
                class="rounded-[6px] border border-[#C9A961] px-4 py-2.5 text-center text-sm font-semibold text-white"
                @click="mobileOpen = false"
              >
                Libro de Reclamaciones
              </Link>
              <Link
                href="/login"
                class="rounded-[6px] bg-white/10 px-4 py-2.5 text-center text-sm font-semibold text-white"
                @click="mobileOpen = false"
              >
                Acceder
              </Link>
            </div>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <main class="flex-1">
      <slot />
    </main>

    <footer class="bg-[#0A1929] text-white">
      <FranjaManta con-trama />
      <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 grid grid-cols-1 gap-10 md:grid-cols-4">
        <div class="space-y-4">
          <div class="flex items-center gap-3">
            <img src="/images/index/logos/logo-horus.png" alt="Horus Group SRL" class="h-10 w-10 rounded-[4px] bg-white p-0.5 object-contain" />
            <div>
              <p class="font-heading text-base font-extrabold">Horus Group SRL</p>
              <p class="text-xs text-[#C9A961]">RUC 20611010977</p>
            </div>
          </div>
          <p class="text-sm text-[#BFCBDA] leading-relaxed">
            Cursos, capacitaciones y asesoramiento profesional en Cajamarca con convenios institucionales y certificación verificable.
          </p>
        </div>

        <div>
          <h3 class="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#C9A961] mb-4">Educación</h3>
          <ul class="space-y-2.5 text-sm text-[#BFCBDA]">
            <li><Link href="/educacion/cursos" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Cursos vigentes</Link></li>
            <li><Link href="/educacion/capacitaciones" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Capacitaciones</Link></li>
            <li><Link href="/educacion/asesoramiento" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Asesoramiento</Link></li>
            <li><Link href="/quienes-somos" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Quiénes somos</Link></li>
          </ul>
        </div>

        <div>
          <h3 class="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#C9A961] mb-4">Legal y ayuda</h3>
          <ul class="space-y-2.5 text-sm text-[#BFCBDA]">
            <li><Link href="/legales/preguntas-frecuentes" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Preguntas frecuentes</Link></li>
            <li><Link href="/legales/libro-reclamaciones" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Libro de Reclamaciones</Link></li>
            <li><Link href="/legales/politicas-privacidad" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Política de privacidad</Link></li>
            <li><Link href="/legales/politicas-devolucion" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Política de devoluciones</Link></li>
            <li><Link href="/legales/politicas-cookies" class="hover:text-white underline-offset-4 hover:underline decoration-[#C9A961]">Política de cookies</Link></li>
          </ul>
        </div>

        <div>
          <h3 class="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#C9A961] mb-4">Contacto</h3>
          <ul class="space-y-3 text-sm text-[#BFCBDA]">
            <li class="flex items-start gap-2.5"><MapPin class="h-4 w-4 text-[#C9A961] shrink-0 mt-0.5" /> Jr. Silva Santisteban 1170, Cajamarca</li>
            <li class="flex items-center gap-2.5">
              <Phone class="h-4 w-4 text-[#C9A961] shrink-0" />
              <a :href="enlaceWhatsapp('51972021374', 'Hola, deseo información sobre sus cursos')" target="_blank" rel="noopener" class="hover:text-white">+51 972 021 374</a>
            </li>
            <li class="flex items-center gap-2.5"><Mail class="h-4 w-4 text-[#C9A961] shrink-0" /> horusgroupcajamarca@gmail.com</li>
            <li class="flex items-start gap-2.5"><Clock class="h-4 w-4 text-[#C9A961] shrink-0 mt-0.5" /> Lun–Vie 9:00–13:00 / 15:00–18:00 · Sáb 9:00–13:00</li>
          </ul>
        </div>
      </div>
      <div class="border-t border-white/10 py-5 text-center text-xs text-[#BFCBDA]">
        © {{ new Date().getFullYear() }} Horus Group SRL. Todos los derechos reservados.
      </div>
    </footer>
  </div>
</template>
