<script setup lang="ts">
import { Head, Link, useForm } from '@inertiajs/vue3';
import AccesoLayout from '@/layouts/AccesoLayout.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Label from '@/components/ui/Label.vue';

const form = useForm({ email: '' });
const enviar = () => form.post('/recuperar-contrasena');
</script>

<template>
  <Head title="Recuperar contraseña" />
  <AccesoLayout>
    <div class="space-y-6">
      <div>
        <h1 class="text-xl font-semibold text-foreground">Recuperar contraseña</h1>
        <p class="text-sm text-muted-foreground mt-1">Te enviaremos un enlace para restablecer tu acceso.</p>
      </div>
      <form class="space-y-4" @submit.prevent="enviar">
        <div class="space-y-1.5">
          <Label for="email">Correo electrónico</Label>
          <Input id="email" v-model="form.email" type="email" required />
          <p v-if="form.errors.email" class="text-xs text-danger-fg">{{ form.errors.email }}</p>
        </div>
        <Button type="submit" :disabled="form.processing" class="w-full">Enviar enlace</Button>
      </form>
      <p class="text-center text-xs">
        <Link href="/login" class="text-primary hover:underline">Volver al inicio de sesión</Link>
      </p>
    </div>
  </AccesoLayout>
</template>
