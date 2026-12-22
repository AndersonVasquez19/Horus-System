<script setup lang="ts">
import { Head, useForm } from '@inertiajs/vue3';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Switch from '@/components/ui/Switch.vue';
import FormField from '@/components/ui/FormField.vue';
import Avatar from '@/components/ui/Avatar.vue';

const props = defineProps<{
  perfil: {
    name: string;
    email: string;
    telefono: string | null;
    notificar_correo: boolean;
    notificar_whatsapp: boolean;
  };
}>();

const form = useForm({
  name: props.perfil.name,
  telefono: props.perfil.telefono || '',
  notificar_correo: props.perfil.notificar_correo,
  notificar_whatsapp: props.perfil.notificar_whatsapp,
  password: '',
  password_confirmation: '',
});

const guardar = () => {
  form.put('/admin/perfil', {
    onSuccess: () => form.reset('password', 'password_confirmation'),
  });
};
</script>

<template>
  <Head title="Mi perfil" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Mi perfil"
      descripcion="Actualiza tus datos personales, preferencias de avisos y contraseña."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Mi perfil' }]"
    />

    <div class="max-w-2xl space-y-6">
      <SectionCard>
        <div class="flex items-center gap-4 mb-6 pb-5 border-b border-border">
          <Avatar :name="perfil.name" size="lg" />
          <div>
            <p class="text-base font-semibold text-foreground">{{ perfil.name }}</p>
            <p class="text-xs text-muted-foreground">{{ perfil.email }}</p>
          </div>
        </div>

        <form class="space-y-4" @submit.prevent="guardar">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nombre completo" required :error="form.errors.name">
              <Input v-model="form.name" required />
            </FormField>
            <FormField label="Teléfono / WhatsApp" :error="form.errors.telefono">
              <Input v-model="form.telefono" />
            </FormField>
          </div>

          <div class="space-y-3 rounded-[10px] border border-border bg-muted/30 p-4">
            <div class="flex items-center justify-between gap-4">
              <div>
                <p class="text-sm font-medium">Notificaciones por correo</p>
                <p class="text-xs text-muted-foreground">Recibe avisos operativos cuando el envío esté habilitado.</p>
              </div>
              <Switch v-model="form.notificar_correo" aria-label="Notificaciones por correo" />
            </div>
            <div class="flex items-center justify-between gap-4 border-t border-border/70 pt-3">
              <div>
                <p class="text-sm font-medium">Notificaciones por WhatsApp</p>
                <p class="text-xs text-muted-foreground">Solo aplica si WhatsApp Cloud API está activo.</p>
              </div>
              <Switch v-model="form.notificar_whatsapp" aria-label="Notificaciones por WhatsApp" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
            <FormField label="Nueva contraseña (opcional)" :error="form.errors.password">
              <Input v-model="form.password" type="password" autocomplete="new-password" />
            </FormField>
            <FormField label="Confirmar contraseña">
              <Input v-model="form.password_confirmation" type="password" autocomplete="new-password" />
            </FormField>
          </div>

          <div class="pt-2">
            <Button type="submit" :disabled="form.processing">Guardar cambios</Button>
          </div>
        </form>
      </SectionCard>
    </div>
  </PanelLayout>
</template>
