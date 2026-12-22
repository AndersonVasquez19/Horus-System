<script setup lang="ts">
import { Head, useForm } from '@inertiajs/vue3';
import { toast } from 'vue-sonner';
import { MapPin, Phone, Mail, Clock } from 'lucide-vue-next';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Textarea from '@/components/ui/Textarea.vue';
import Label from '@/components/ui/Label.vue';

const form = useForm({
  nombre: '',
  email: '',
  telefono: '',
  asunto: '',
  mensaje: '',
});

const enviar = () => {
  form.post('/contactos', {
    preserveScroll: true,
    onSuccess: () => {
      form.reset();
      toast.success('Mensaje enviado correctamente.');
    },
  });
};
</script>

<template>
  <Head title="Contactos" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div class="lg:col-span-5 space-y-6">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-4xl font-extrabold tracking-[-0.03em] text-[#0A2540]">Contáctanos</h1>
          <p class="text-[#44546A] leading-relaxed">
            Escríbenos para consultar sobre cursos, inscripciones, capacitaciones empresariales o asesoramiento.
          </p>
          <div class="space-y-4 border-t-2 border-[#0A2540] pt-6 text-sm text-[#44546A]">
            <p class="flex items-start gap-3"><MapPin class="h-5 w-5 text-[#856424] shrink-0" /> Jr. Silva Santisteban 1170 - Barrio San Sebastián, Cajamarca</p>
            <p class="flex items-center gap-3"><Phone class="h-5 w-5 text-[#856424] shrink-0" /> +51 972 021 374</p>
            <p class="flex items-center gap-3"><Mail class="h-5 w-5 text-[#856424] shrink-0" /> horusgroupcajamarca@gmail.com</p>
            <p class="flex items-start gap-3"><Clock class="h-5 w-5 text-[#856424] shrink-0" /> Lun–Vie: 9:00–13:00 y 15:00–18:00 · Sáb: 9:00–13:00</p>
          </div>
        </div>

        <form class="lg:col-span-7 rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-6 sm:p-8 space-y-4" @submit.prevent="enviar">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <Label for="nombre">Nombre completo</Label>
              <Input id="nombre" v-model="form.nombre" required />
              <p v-if="form.errors.nombre" class="text-xs text-danger-fg">{{ form.errors.nombre }}</p>
            </div>
            <div class="space-y-1.5">
              <Label for="email">Correo electrónico</Label>
              <Input id="email" v-model="form.email" type="email" required />
              <p v-if="form.errors.email" class="text-xs text-danger-fg">{{ form.errors.email }}</p>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <Label for="telefono">Teléfono (opcional)</Label>
              <Input id="telefono" v-model="form.telefono" />
            </div>
            <div class="space-y-1.5">
              <Label for="asunto">Asunto</Label>
              <Input id="asunto" v-model="form.asunto" required />
              <p v-if="form.errors.asunto" class="text-xs text-danger-fg">{{ form.errors.asunto }}</p>
            </div>
          </div>
          <div class="space-y-1.5">
            <Label for="mensaje">Mensaje</Label>
            <Textarea id="mensaje" v-model="form.mensaje" :rows="5" required />
            <p v-if="form.errors.mensaje" class="text-xs text-danger-fg">{{ form.errors.mensaje }}</p>
          </div>
          <Button type="submit" :disabled="form.processing" class="!bg-[#0A2540] !rounded-[6px] hover:!bg-[#153A59]">
            {{ form.processing ? 'Enviando...' : 'Enviar mensaje' }}
          </Button>
        </form>
      </div>
    </section>
  </SitioLayout>
</template>
