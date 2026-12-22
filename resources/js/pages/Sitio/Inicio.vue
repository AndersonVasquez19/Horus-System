<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { ArrowRight, MessageCircle, Award, Users, BookOpen, Calendar, Clock } from 'lucide-vue-next';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import FranjaManta from '@/components/sitio/FranjaManta.vue';
import { enlaceWhatsapp } from '@/lib/formato';
import type { CursoPublico } from '@/types';

defineProps<{ cursos: CursoPublico[] }>();

const convenios = [
  { sigla: 'CORLAD', nombre: 'Colegio de Licenciados en Administración — Cajamarca', img: '/images/index/convenios-fotos/convenio-corlad.jpg' },
  { sigla: 'CEP CR XIII', nombre: 'Colegio de Enfermeros del Perú — Cajamarca', img: '/images/index/convenios-fotos/convenio-cep-cr13.jpg' },
  { sigla: 'CEP CR II', nombre: 'Colegio de Enfermeros del Perú — La Libertad', img: '/images/index/convenios-fotos/convenio-cep-cr2.jpg' },
  { sigla: 'CEC', nombre: 'Colegio de Economistas de Cajamarca', img: '/images/index/convenios-fotos/convenio-economistas.jpg' },
  { sigla: 'ISAM', nombre: 'Instituto Superior ISAM', img: '/images/index/convenios-fotos/convenio-isam.jpg' },
];

const cifras = [
  { valor: '5+', etiqueta: 'Convenios institucionales activos' },
  { valor: '3', etiqueta: 'Modalidades: presencial, virtual y semipresencial' },
  { valor: '100%', etiqueta: 'Certificación física y digital verificable' },
  { valor: '48 h', etiqueta: 'Atención de consultas de asesoramiento' },
];
</script>

<template>
  <Head>
    <title>Horus Group SRL — Cursos, capacitaciones y formación profesional en Cajamarca</title>
    <meta name="description" content="Cursos independientes, capacitaciones para equipos y asesoramiento educativo, empresarial y legal en Cajamarca, con certificación física y digital verificable por QR." />
  </Head>
  <SitioLayout>
    <!-- Portada -->
    <section class="superficie-clara bg-white py-16 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div class="lg:col-span-7 space-y-6">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-[clamp(2.4rem,5vw,4.2rem)] font-extrabold leading-[1.03] tracking-[-0.035em] text-[#0A2540] text-balance">
            Formación práctica con respaldo institucional en
            <span class="relative inline-block">
              Cajamarca
              <span class="subrayado-hilo absolute bottom-0 left-0 h-[4px] w-full bg-[#C9A961]" aria-hidden="true" />
            </span>
          </h1>
          <p class="max-w-[56ch] text-base sm:text-lg text-[#44546A] leading-relaxed">
            Cursos independientes, capacitaciones para equipos y asesoramiento educativo, empresarial y legal, con certificación física y digital verificable por código QR.
          </p>
          <div class="flex flex-wrap gap-3 pt-2">
            <Link
              href="/educacion/cursos"
              class="inline-flex items-center gap-2 rounded-[6px] bg-[#0A2540] px-6 py-3.5 text-sm font-semibold text-white shadow-[var(--shadow-reposo)] transition-colors hover:bg-[#153A59] group"
            >
              Ver cursos vigentes
              <ArrowRight class="h-4 w-4 text-[#C9A961] transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              :href="enlaceWhatsapp('51972021374', 'Hola, deseo consultar sobre sus cursos y capacitaciones')"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center gap-2 rounded-[6px] border border-[#0A2540]/25 px-6 py-3.5 text-sm font-semibold text-[#0A2540] hover:border-[#0A2540] hover:bg-[#EEF1F5]"
            >
              <MessageCircle class="h-4 w-4" />
              Escribir por WhatsApp
            </a>
          </div>
        </div>

        <div class="lg:col-span-5">
          <div class="bg-[#0A2540] p-2 shadow-[var(--shadow-reposo)]">
            <div class="listas-fina mb-2" />
            <div class="overflow-hidden aspect-[4/3] bg-[#0A1929]">
              <img
                src="/images/index/hero/hero-capacitaciones.jpg"
                alt="Participantes de una capacitación de Horus Group en Cajamarca"
                class="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
              />
            </div>
            <div class="listas-fina mt-2" />
          </div>
        </div>
      </div>
    </section>

    <!-- Banda de cifras -->
    <section class="bg-[#0A1929] text-white py-12">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
        <div v-for="(c, i) in cifras" :key="c.etiqueta" class="space-y-2">
          <div class="h-[2px] w-12 bg-[#C9A961] hilo-tenso" :style="{ animationDelay: `${i * 120}ms` }" />
          <p class="font-heading text-3xl sm:text-4xl font-extrabold tabular tracking-tight">{{ c.valor }}</p>
          <p class="text-sm text-[#BFCBDA]">{{ c.etiqueta }}</p>
        </div>
      </div>
    </section>

    <!-- Áreas de formación -->
    <section class="superficie-clara bg-[#EEF1F5] py-20 lg:py-28">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="mb-12 space-y-4">
          <SelloTejido color="ink" :size="32" />
          <h2 class="font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#0A2540]">
            Áreas de formación
          </h2>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link href="/educacion/cursos" class="group rounded-[6px] border border-[#D5DCE5] bg-white p-7 shadow-[var(--shadow-reposo)] transition hover:border-[#0A2540]">
            <BookOpen class="h-6 w-6 text-[#0A2540] mb-4" />
            <h3 class="font-heading text-xl font-bold text-[#0A2540] mb-2">Cursos independientes</h3>
            <p class="text-sm text-[#44546A] leading-relaxed mb-5">Programas teórico-prácticos actualizados en modalidades presencial, virtual y semipresencial.</p>
            <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A2540] border-b-2 border-[#C9A961] pb-0.5">Explorar cursos <ArrowRight class="h-4 w-4" /></span>
          </Link>

          <Link href="/educacion/capacitaciones" class="group rounded-[6px] border border-[#D5DCE5] bg-white p-7 shadow-[var(--shadow-reposo)] transition hover:border-[#0A2540]">
            <Users class="h-6 w-6 text-[#0A2540] mb-4" />
            <h3 class="font-heading text-xl font-bold text-[#0A2540] mb-2">Capacitaciones</h3>
            <p class="text-sm text-[#44546A] leading-relaxed mb-5">Programas a medida para empresas, equipos de trabajo y colegios profesionales.</p>
            <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A2540] border-b-2 border-[#C9A961] pb-0.5">Ver programas <ArrowRight class="h-4 w-4" /></span>
          </Link>

          <Link href="/educacion/asesoramiento" class="group rounded-[6px] border border-[#D5DCE5] bg-white p-7 shadow-[var(--shadow-reposo)] transition hover:border-[#0A2540]">
            <Award class="h-6 w-6 text-[#0A2540] mb-4" />
            <h3 class="font-heading text-xl font-bold text-[#0A2540] mb-2">Asesoramiento</h3>
            <p class="text-sm text-[#44546A] leading-relaxed mb-5">Orientación educativa (tesis e investigación), empresarial y legal con respuesta en 48 h hábiles.</p>
            <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A2540] border-b-2 border-[#C9A961] pb-0.5">Conocer más <ArrowRight class="h-4 w-4" /></span>
          </Link>
        </div>
      </div>
    </section>

    <!-- Cursos vigentes -->
    <section class="superficie-clara bg-white py-20 lg:py-28">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-end justify-between gap-4 mb-12">
          <div class="space-y-4">
            <SelloTejido color="ink" :size="32" />
            <h2 class="font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#0A2540]">
              Cursos vigentes
            </h2>
          </div>
          <Link href="/educacion/cursos" class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0A2540] border-b-2 border-[#C9A961] pb-0.5">
            Ver catálogo completo <ArrowRight class="h-4 w-4" />
          </Link>
        </div>

        <div v-if="cursos.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <article
            v-for="curso in cursos"
            :key="curso.id"
            class="flex flex-col rounded-[6px] border border-[#D5DCE5] bg-white overflow-hidden shadow-[var(--shadow-reposo)] transition hover:border-[#0A2540]"
          >
            <Link :href="`/educacion/cursos/${curso.slug}`" class="relative aspect-[16/10] bg-[#0A1929] overflow-hidden block">
              <img v-if="curso.imagen_url" :src="curso.imagen_url" :alt="curso.titulo" class="h-full w-full object-cover" />
              <div v-else class="trama-rombos flex h-full w-full items-center justify-center">
                <SelloTejido color="gold" :size="44" />
              </div>
              <span class="absolute left-3 top-3 rounded-[4px] bg-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0A2540]">
                {{ curso.modalidad }}
              </span>
            </Link>
            <div class="flex flex-1 flex-col p-6">
              <h3 class="font-heading text-lg font-bold text-[#0A2540] mb-2">
                <Link :href="`/educacion/cursos/${curso.slug}`" class="hover:underline">{{ curso.titulo }}</Link>
              </h3>
              <p class="text-sm text-[#44546A] mb-4 flex-1">{{ curso.resumen }}</p>
              <div class="border-t border-[#D5DCE5] pt-3 space-y-1.5 text-xs text-[#44546A]">
                <p v-if="curso.inicio" class="flex items-center gap-2"><Calendar class="h-3.5 w-3.5 text-[#856424]" /> Inicio: {{ curso.inicio }}</p>
                <p v-if="curso.duracion" class="flex items-center gap-2"><Clock class="h-3.5 w-3.5 text-[#856424]" /> Duración: {{ curso.duracion }}</p>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-10 text-center space-y-3">
          <div class="flex justify-center"><SelloTejido color="ink" :size="28" /></div>
          <p class="font-heading text-lg font-bold text-[#0A2540]">Próximas convocatorias en preparación</p>
          <p class="text-sm text-[#44546A]">Escríbenos por WhatsApp para conocer las próximas fechas de inicio.</p>
        </div>
      </div>
    </section>

    <!-- Convenios -->
    <section id="convenios" class="bg-[#0A1929] text-white">
      <FranjaManta con-trama />
      <div class="mx-auto max-w-7xl px-4 py-20 lg:py-28 sm:px-6 lg:px-8">
        <div class="mb-12 space-y-4">
          <SelloTejido color="gold" :size="32" />
          <h2 class="font-heading text-[clamp(2rem,4vw,3rem)] font-extrabold leading-[1.05] tracking-[-0.03em]">
            Convenios institucionales
          </h2>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div v-for="conv in convenios" :key="conv.sigla" class="rounded-[6px] border border-white/15 bg-[#0A2540] overflow-hidden">
            <div class="aspect-[16/10] bg-[#0A1929] overflow-hidden">
              <img :src="conv.img" :alt="conv.nombre" class="h-full w-full object-cover" />
            </div>
            <div class="listas-fina" />
            <div class="p-5">
              <p class="font-heading text-xs font-bold uppercase tracking-[0.14em] text-[#C9A961] mb-1">{{ conv.sigla }}</p>
              <p class="text-sm font-medium text-white leading-snug">{{ conv.nombre }}</p>
            </div>
          </div>
        </div>

        <div class="mt-12 flex flex-wrap items-center justify-center gap-8 border-t border-white/15 pt-10">
          <img src="/images/index/logos/logo-convenio-administracion.jpg" alt="Colegio de Licenciados en Administración" class="h-12 w-auto rounded bg-white p-1.5 object-contain" />
          <img src="/images/index/logos/logo-convenio-economistas.jpg" alt="Colegio de Economistas de Cajamarca" class="h-12 w-auto rounded bg-white p-1.5 object-contain" />
          <img src="/images/index/logos/logo-convenio-enfermeros.png" alt="Colegio de Enfermeros del Perú" class="h-12 w-auto rounded bg-white p-1.5 object-contain" />
          <img src="/images/index/logos/logo-convenio-isam.png" alt="Instituto Superior ISAM" class="h-12 w-auto rounded bg-white p-1.5 object-contain" />
        </div>
      </div>
    </section>

    <!-- Cierre -->
    <section class="bg-[#0A2540] text-white">
      <FranjaManta />
      <div class="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
        <div class="space-y-3 max-w-2xl">
          <h2 class="font-heading text-[clamp(2rem,4.5vw,3.5rem)] font-extrabold leading-[1.05] tracking-[-0.03em]">
            ¿Listo para dar el siguiente paso?
          </h2>
          <p class="text-[#BFCBDA] text-base sm:text-lg">
            Consulta horarios, modalidades e inscripciones directamente con nuestro equipo en Cajamarca.
          </p>
        </div>
        <div class="flex flex-wrap gap-3">
          <a
            :href="enlaceWhatsapp('51972021374', 'Hola, deseo inscribirme en un curso')"
            target="_blank"
            rel="noopener"
            class="rounded-[6px] bg-white px-6 py-3.5 text-sm font-semibold text-[#0A2540] hover:bg-[#E8DCC4]"
          >
            Consultar por WhatsApp
          </a>
          <Link
            href="/contactos"
            class="rounded-[6px] border border-[#C9A961] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#C9A961] hover:text-[#0A1929]"
          >
            Ir a contactos
          </Link>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
