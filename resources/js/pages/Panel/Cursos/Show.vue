<script setup lang="ts">
import { ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import { Globe, Archive, ExternalLink, Calendar, Clock } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import WorkspaceDetail from '@/components/panel/WorkspaceDetail.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import EmptyState from '@/components/panel/EmptyState.vue';
import RejillaCupos from '@/components/panel/RejillaCupos.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Textarea from '@/components/ui/Textarea.vue';
import Select from '@/components/ui/Select.vue';
import Switch from '@/components/ui/Switch.vue';
import FormField from '@/components/ui/FormField.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { useSesionStore } from '@/stores/sesion';
import { formatoFecha, formatoMoneda } from '@/lib/formato';

const props = defineProps<{
  curso: {
    id: number;
    codigo: string;
    slug: string;
    nombre: string;
    descripcion: string;
    modalidad: string;
    duracion_horas: number;
    precio: string;
    grupo_whatsapp_url: string | null;
    estado: string;
    publicacion: {
      publicado: boolean;
      titulo_publico: string;
      resumen: string;
      descripcion_publica: string | null;
      modalidad_publica: string;
      duracion_texto: string | null;
      inicio_texto: string | null;
      horario_texto: string | null;
      certificacion_texto: string | null;
      temario: string | null;
      imagen_ruta: string | null;
      vigente_desde: string | null;
      vigente_hasta: string | null;
    } | null;
    convocatorias: Array<{
      id: number;
      identificador: string;
      codigo: string;
      nombre: string;
      estado: string;
      fecha_inicio: string;
      cupos_maximos: number;
      cupos_ocupados: number;
    }>;
  };
}>();

const sesion = useSesionStore();
const tab = ref('info');
const confirmarArchivo = ref(false);

const cursoForm = useForm({
  nombre: props.curso.nombre,
  descripcion: props.curso.descripcion,
  modalidad: props.curso.modalidad,
  duracion_horas: props.curso.duracion_horas,
  precio: props.curso.precio,
  grupo_whatsapp_url: props.curso.grupo_whatsapp_url || '',
  estado: props.curso.estado,
});

const pubForm = useForm({
  publicado: props.curso.publicacion?.publicado ?? false,
  titulo_publico: props.curso.publicacion?.titulo_publico ?? props.curso.nombre,
  resumen: props.curso.publicacion?.resumen ?? '',
  descripcion_publica: props.curso.publicacion?.descripcion_publica ?? '',
  modalidad_publica: props.curso.publicacion?.modalidad_publica ?? props.curso.modalidad,
  duracion_texto: props.curso.publicacion?.duracion_texto ?? `${props.curso.duracion_horas} horas`,
  inicio_texto: props.curso.publicacion?.inicio_texto ?? '',
  horario_texto: props.curso.publicacion?.horario_texto ?? '',
  certificacion_texto: props.curso.publicacion?.certificacion_texto ?? 'Certificado físico y digital con código QR',
  temario: props.curso.publicacion?.temario ?? '',
  vigente_desde: props.curso.publicacion?.vigente_desde?.slice(0, 10) ?? '',
  vigente_hasta: props.curso.publicacion?.vigente_hasta?.slice(0, 10) ?? '',
  imagen: null as File | null,
});

const guardarCurso = () => cursoForm.put(`/admin/cursos/${props.curso.id}`);
const guardarPublicacion = () => pubForm.post(`/admin/cursos/${props.curso.id}/publicacion`, { forceFormData: true });
const archivarCurso = () => router.delete(`/admin/cursos/${props.curso.id}`);
</script>

<template>
  <Head :title="curso.nombre" />
  <PanelLayout>
    <CabeceraPagina
      :titulo="curso.nombre"
      :descripcion="`${curso.codigo} · ${curso.duracion_horas} h · ${curso.modalidad}`"
      :breadcrumbs="[
        { label: 'Tablero', href: '/admin' },
        { label: 'Cursos', href: '/admin/cursos' },
        { label: curso.codigo },
      ]"
    >
      <a
        v-if="curso.publicacion?.publicado"
        :href="`/educacion/cursos/${curso.slug}`"
        target="_blank"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium hover:bg-accent"
      >
        <ExternalLink class="h-4 w-4 text-primary" /> Ver en web
      </a>
    </CabeceraPagina>

    <WorkspaceDetail>
      <Tabs v-model="tab">
        <TabsList>
          <TabsTrigger value="info">Datos del curso</TabsTrigger>
          <TabsTrigger value="publicacion">Publicación web</TabsTrigger>
          <TabsTrigger value="convocatorias">Convocatorias ({{ curso.convocatorias.length }})</TabsTrigger>
        </TabsList>

        <TabsContent value="info">
          <SectionCard title="Información académica" description="Configuración interna del curso.">
            <form class="space-y-4" @submit.prevent="guardarCurso">
              <FormField label="Nombre del curso" required :error="cursoForm.errors.nombre">
                <Input v-model="cursoForm.nombre" :disabled="!sesion.puede('cursos.editar')" required />
              </FormField>
              <FormField label="Descripción" required :error="cursoForm.errors.descripcion">
                <Textarea v-model="cursoForm.descripcion" :rows="4" :disabled="!sesion.puede('cursos.editar')" required />
              </FormField>
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <FormField label="Modalidad" :error="cursoForm.errors.modalidad">
                  <Select
                    v-model="cursoForm.modalidad"
                    :disabled="!sesion.puede('cursos.editar')"
                    :options="[
                      { value: 'virtual', label: 'Virtual' },
                      { value: 'presencial', label: 'Presencial' },
                      { value: 'semipresencial', label: 'Semipresencial' },
                    ]"
                  />
                </FormField>
                <FormField label="Horas" :error="cursoForm.errors.duracion_horas">
                  <Input v-model="cursoForm.duracion_horas" type="number" min="1" max="2000" :disabled="!sesion.puede('cursos.editar')" />
                </FormField>
                <FormField label="Precio (S/)" :error="cursoForm.errors.precio">
                  <Input v-model="cursoForm.precio" type="number" step="0.01" min="0" :disabled="!sesion.puede('cursos.editar')" />
                </FormField>
                <FormField label="Estado" :error="cursoForm.errors.estado">
                  <Select
                    v-model="cursoForm.estado"
                    :disabled="!sesion.puede('cursos.editar')"
                    :options="[
                      { value: 'activo', label: 'Activo' },
                      { value: 'inactivo', label: 'Inactivo' },
                    ]"
                  />
                </FormField>
              </div>
              <FormField label="Grupo de WhatsApp del curso" hint="Se usa como enlace rápido para agregar estudiantes matriculados." :error="cursoForm.errors.grupo_whatsapp_url">
                <Input v-model="cursoForm.grupo_whatsapp_url" type="url" placeholder="https://chat.whatsapp.com/..." :disabled="!sesion.puede('cursos.editar')" />
              </FormField>
              <div v-if="sesion.puede('cursos.editar')" class="pt-1">
                <Button type="submit" :disabled="cursoForm.processing">Guardar cambios</Button>
              </div>
            </form>
          </SectionCard>
        </TabsContent>

        <TabsContent value="publicacion">
          <SectionCard title="Ficha editorial para la web pública" description="Controla exactamente qué ve el visitante en /educacion/cursos.">
            <form v-if="sesion.puede('cursos.publicar')" class="space-y-4" @submit.prevent="guardarPublicacion">
              <div class="flex items-center justify-between rounded-[10px] border border-border bg-muted/40 p-3.5">
                <div>
                  <p class="text-sm font-medium text-foreground">Visible en la web pública</p>
                  <p class="text-xs text-muted-foreground">Solo aparece si está activo y dentro de su vigencia.</p>
                </div>
                <Switch v-model="pubForm.publicado" aria-label="Visible en la web pública" />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Título público" required :error="pubForm.errors.titulo_publico">
                  <Input v-model="pubForm.titulo_publico" required />
                </FormField>
                <FormField label="Modalidad pública" :error="pubForm.errors.modalidad_publica">
                  <Select
                    v-model="pubForm.modalidad_publica"
                    :options="[
                      { value: 'virtual', label: 'Virtual' },
                      { value: 'presencial', label: 'Presencial' },
                      { value: 'semipresencial', label: 'Semipresencial' },
                    ]"
                  />
                </FormField>
              </div>

              <FormField label="Resumen breve (tarjeta)" required :error="pubForm.errors.resumen">
                <Textarea v-model="pubForm.resumen" :rows="2" required />
              </FormField>
              <FormField label="Descripción completa" :error="pubForm.errors.descripcion_publica">
                <Textarea v-model="pubForm.descripcion_publica" :rows="4" />
              </FormField>
              <FormField label="Temario (una línea por módulo o tema)" :error="pubForm.errors.temario">
                <Textarea v-model="pubForm.temario" :rows="5" placeholder="Módulo 1: Fundamentos&#10;Módulo 2: Casos prácticos" />
              </FormField>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FormField label="Duración texto"><Input v-model="pubForm.duracion_texto" /></FormField>
                <FormField label="Inicio texto"><Input v-model="pubForm.inicio_texto" placeholder="Ej. 15 de enero" /></FormField>
                <FormField label="Horario texto"><Input v-model="pubForm.horario_texto" placeholder="Ej. Lun y Mié 7 pm" /></FormField>
              </div>

              <FormField label="Certificación texto"><Input v-model="pubForm.certificacion_texto" /></FormField>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Vigente desde" :error="pubForm.errors.vigente_desde"><Input v-model="pubForm.vigente_desde" type="date" /></FormField>
                <FormField label="Vigente hasta" :error="pubForm.errors.vigente_hasta"><Input v-model="pubForm.vigente_hasta" type="date" /></FormField>
              </div>

              <FormField label="Imagen referencial (JPG/PNG/WebP, máx. 2 MB)" :error="pubForm.errors.imagen">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-[7px] file:border file:border-border-strong file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-accent"
                  @change="pubForm.imagen = (($event.target as HTMLInputElement).files?.[0] ?? null)"
                />
              </FormField>

              <Button type="submit" :disabled="pubForm.processing">Guardar ficha pública</Button>
            </form>
            <p v-else class="text-sm text-muted-foreground">No tienes permiso para editar la publicación web.</p>
          </SectionCard>
        </TabsContent>

        <TabsContent value="convocatorias">
          <SectionCard title="Ediciones de este curso" body-class="p-0">
            <template #actions>
              <Link href="/admin/convocatorias" class="text-xs font-medium text-primary hover:underline">Gestionar ediciones →</Link>
            </template>
            <div v-if="curso.convocatorias.length > 0" class="divide-y divide-border/80">
              <Link
                v-for="c in curso.convocatorias"
                :key="c.id"
                :href="`/admin/convocatorias/${c.identificador}`"
                class="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-accent/45 transition-colors"
              >
                <div>
                  <p class="text-sm font-semibold text-foreground">{{ c.nombre }}</p>
                  <p class="text-xs text-muted-foreground font-mono">{{ c.codigo }} · Inicio {{ formatoFecha(c.fecha_inicio) }}</p>
                </div>
                <div class="flex items-center gap-4">
                  <EstadoBadge dominio="convocatoria" :valor="c.estado" />
                  <RejillaCupos :ocupados="c.cupos_ocupados" :maximos="c.cupos_maximos" />
                </div>
              </Link>
            </div>
            <EmptyState v-else title="Sin convocatorias" description="Crea una edición en la sección de Convocatorias." />
          </SectionCard>
        </TabsContent>
      </Tabs>

      <template #aside>
        <!-- Vista previa editorial en vivo -->
        <SectionCard title="Vista previa en la web" body-class="p-3">
          <article class="rounded-[8px] border border-border bg-white overflow-hidden">
            <div class="relative aspect-[16/10] bg-[#0A1929] flex items-center justify-center overflow-hidden">
              <img v-if="curso.publicacion?.imagen_ruta" :src="`/storage/${curso.publicacion.imagen_ruta}`" :alt="pubForm.titulo_publico" class="h-full w-full object-cover" />
              <Globe v-else class="h-7 w-7 text-[#C9A961]/70" />
              <span class="absolute left-2.5 top-2.5 rounded bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0A2540]">
                {{ pubForm.modalidad_publica }}
              </span>
            </div>
            <div class="p-3.5 space-y-1.5">
              <p class="text-sm font-semibold text-[#0A2540] line-clamp-2">{{ pubForm.titulo_publico || curso.nombre }}</p>
              <p class="text-xs text-muted-foreground line-clamp-2">{{ pubForm.resumen || 'Agrega un resumen editorial en «Publicación web».' }}</p>
              <div class="pt-2 flex items-center gap-3 text-[11px] text-muted-foreground border-t border-border/70">
                <span v-if="pubForm.inicio_texto" class="inline-flex items-center gap-1"><Calendar class="h-3 w-3" /> {{ pubForm.inicio_texto }}</span>
                <span v-if="pubForm.duracion_texto" class="inline-flex items-center gap-1"><Clock class="h-3 w-3" /> {{ pubForm.duracion_texto }}</span>
              </div>
            </div>
          </article>
        </SectionCard>

        <SectionCard title="Resumen">
          <div class="space-y-2.5 text-xs">
            <div class="flex justify-between"><span class="text-muted-foreground">Precio</span><span class="font-semibold tabular">{{ formatoMoneda(curso.precio) }}</span></div>
            <div class="flex justify-between"><span class="text-muted-foreground">Estado</span><EstadoBadge dominio="general" :valor="curso.estado" /></div>
            <div class="flex justify-between"><span class="text-muted-foreground">Web pública</span><span class="font-medium">{{ pubForm.publicado ? 'Publicado' : 'Borrador' }}</span></div>
          </div>
        </SectionCard>

        <SectionCard v-if="sesion.puede('cursos.eliminar')" class="border-danger-solid/25">
          <p class="text-xs text-muted-foreground mb-3">Archivar oculta el curso del catálogo activo sin borrar matrículas históricas.</p>
          <Button variant="outline" size="sm" class="w-full text-danger-fg hover:bg-danger-bg" @click="confirmarArchivo = true">
            <Archive class="h-4 w-4" /> Archivar curso
          </Button>
        </SectionCard>
      </template>
    </WorkspaceDetail>

    <ConfirmDialog
      v-model:open="confirmarArchivo"
      title="Archivar curso"
      :description="`El curso «${curso.nombre}» dejará de estar activo para nuevas matrículas.`"
      confirm-label="Archivar"
      destructive
      @confirm="archivarCurso"
    />
  </PanelLayout>
</template>
