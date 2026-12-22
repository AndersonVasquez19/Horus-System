<script setup lang="ts">
import { Head, useForm } from '@inertiajs/vue3';
import AccesoLayout from '@/layouts/AccesoLayout.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Label from '@/components/ui/Label.vue';

const props = defineProps<{ token: string; email: string }>();

const form = useForm({
  token: props.token,
  email: props.email,
  password: '',
  password_confirmation: '',
});

const enviar = () => form.post('/restablecer-contrasena');
</script>

<template>
  <Head title="Restablecer contraseña" />
  <AccesoLayout>
    <div class="space-y-6">
      <div>
        <h1 class="text-xl font-semibold text-foreground">Restablecer contraseña</h1>
        <p class="text-sm text-muted-foreground mt-1">Define una nueva contraseña segura.</p>
      </div>
      <form class="space-y-4" @submit.prevent="enviar">
        <div class="space-y-1.5">
          <Label for="email">Correo</Label>
          <Input id="email" v-model="form.email" type="email" required />
        </div>
        <div class="space-y-1.5">
          <Label for="password">Nueva contraseña</Label>
          <Input id="password" v-model="form.password" type="password" required />
          <p v-if="form.errors.password" class="text-xs text-danger-fg">{{ form.errors.password }}</p>
        </div>
        <div class="space-y-1.5">
          <Label for="password_confirmation">Confirmar contraseña</Label>
          <Input id="password_confirmation" v-model="form.password_confirmation" type="password" required />
        </div>
        <Button type="submit" :disabled="form.processing" class="w-full">Guardar contraseña</Button>
      </form>
    </div>
  </AccesoLayout>
</template>
