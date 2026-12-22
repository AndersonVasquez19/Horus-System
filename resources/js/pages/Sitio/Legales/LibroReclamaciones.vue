<script setup lang="ts">
import { Head, useForm } from '@inertiajs/vue3';
import { toast } from 'vue-sonner';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Textarea from '@/components/ui/Textarea.vue';
import Label from '@/components/ui/Label.vue';

defineProps<{ habilitado: boolean }>();

const form = useForm({
  tipo: 'reclamo',
  consumidor_nombre: '',
  consumidor_documento_tipo: 'DNI',
  consumidor_documento: '',
  consumidor_email: '',
  consumidor_telefono: '',
  consumidor_direccion: '',
  es_menor: false,
  apoderado_nombre: '',
  bien_tipo: 'servicio',
  monto_reclamado: '',
  bien_descripcion: '',
  detalle: '',
  pedido: '',
});

const enviar = () => {
  form.post('/legales/libro-reclamaciones', {
    preserveScroll: true,
    onSuccess: () => {
      form.reset();
      toast.success('Hoja registrada correctamente.');
    },
  });
};
</script>

<template>
  <Head title="Libro de Reclamaciones" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div class="space-y-3">
          <SelloTejido color="ink" :size="28" />
          <h1 class="font-heading text-3xl sm:text-4xl font-extrabold text-[#0A2540]">Libro de Reclamaciones Virtual</h1>
          <p class="text-sm text-[#44546A]">Horus Group SRL · RUC 20611010977 · Jr. Silva Santisteban 1170, Cajamarca. Plazo de respuesta: 15 días hábiles.</p>
        </div>

        <form v-if="habilitado" class="space-y-5 rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-6 sm:p-8" @submit.prevent="enviar">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <Label for="tipo">Tipo</Label>
              <select id="tipo" v-model="form.tipo" class="flex h-9 w-full rounded-[8px] border border-input bg-card px-3 text-sm">
                <option value="reclamo">Reclamo (disconformidad con el servicio)</option>
                <option value="queja">Queja (malestar en la atención)</option>
              </select>
            </div>
            <div class="space-y-1.5">
              <Label for="bien_tipo">Bien contratado</Label>
              <select id="bien_tipo" v-model="form.bien_tipo" class="flex h-9 w-full rounded-[8px] border border-input bg-card px-3 text-sm">
                <option value="servicio">Servicio</option>
                <option value="producto">Producto</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <Label for="consumidor_nombre">Nombre completo</Label>
              <Input id="consumidor_nombre" v-model="form.consumidor_nombre" required />
            </div>
            <div class="space-y-1.5">
              <Label for="consumidor_email">Correo electrónico</Label>
              <Input id="consumidor_email" v-model="form.consumidor_email" type="email" required />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="space-y-1.5">
              <Label for="doc_tipo">Tipo doc.</Label>
              <select id="doc_tipo" v-model="form.consumidor_documento_tipo" class="flex h-9 w-full rounded-[8px] border border-input bg-card px-3 text-sm">
                <option value="DNI">DNI</option>
                <option value="CE">CE</option>
                <option value="PASAPORTE">Pasaporte</option>
              </select>
            </div>
            <div class="space-y-1.5">
              <Label for="consumidor_documento">N.º Documento</Label>
              <Input id="consumidor_documento" v-model="form.consumidor_documento" required />
            </div>
            <div class="space-y-1.5">
              <Label for="consumidor_telefono">Teléfono</Label>
              <Input id="consumidor_telefono" v-model="form.consumidor_telefono" />
            </div>
          </div>

          <div class="space-y-1.5">
            <Label for="bien_descripcion">Descripción del bien o servicio</Label>
            <Textarea id="bien_descripcion" v-model="form.bien_descripcion" :rows="2" required />
          </div>
          <div class="space-y-1.5">
            <Label for="detalle">Detalle del reclamo o queja</Label>
            <Textarea id="detalle" v-model="form.detalle" :rows="4" required />
          </div>
          <div class="space-y-1.5">
            <Label for="pedido">Pedido del consumidor</Label>
            <Textarea id="pedido" v-model="form.pedido" :rows="3" required />
          </div>
          <Button type="submit" :disabled="form.processing" class="!bg-[#0A2540] !rounded-[6px]">
            {{ form.processing ? 'Registrando...' : 'Enviar hoja de reclamación' }}
          </Button>
        </form>

        <div v-else class="rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-8 text-sm text-[#44546A]">
          La recepción virtual está temporalmente deshabilitada. Escríbenos a horusgroupcajamarca@gmail.com.
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
