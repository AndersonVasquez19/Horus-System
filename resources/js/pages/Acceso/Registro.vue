<script setup lang="ts">
import { Head, Link, useForm } from '@inertiajs/vue3';
import AccesoLayout from '@/layouts/AccesoLayout.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Label from '@/components/ui/Label.vue';

const form = useForm({
  name: '',
  email: '',
  password: '',
  password_confirmation: '',
});

const enviar = () => {
  form.post('/registro', { onFinish: () => form.reset('password', 'password_confirmation') });
};
</script>

<template>
  <Head title="Crear cuenta" />
  <AccesoLayout>
    <div class="space-y-6">
      <div>
        <h1 class="text-xl font-semibold text-foreground">Crear cuenta</h1>
        <p class="text-sm text-muted-foreground mt-1">Registro público en Horus Group SRL.</p>
      </div>

      <form class="space-y-4" @submit.prevent="enviar">
        <div class="space-y-1.5">
          <Label for="name">Nombre completo</Label>
          <Input id="name" v-model="form.name" required />
          <p v-if="form.errors.name" class="text-xs text-danger-fg">{{ form.errors.name }}</p>
        </div>

        <div class="space-y-1.5">
          <Label for="email">Correo electrónico</Label>
          <Input id="email" v-model="form.email" type="email" required />
          <p v-if="form.errors.email" class="text-xs text-danger-fg">{{ form.errors.email }}</p>
        </div>

        <div class="space-y-1.5">
          <Label for="password">Contraseña</Label>
          <Input id="password" v-model="form.password" type="password" required />
          <p v-if="form.errors.password" class="text-xs text-danger-fg">{{ form.errors.password }}</p>
        </div>

        <div class="space-y-1.5">
          <Label for="password_confirmation">Confirmar contraseña</Label>
          <Input id="password_confirmation" v-model="form.password_confirmation" type="password" required />
        </div>

        <Button type="submit" :disabled="form.processing" class="w-full">
          {{ form.processing ? 'Creando cuenta...' : 'Registrarme' }}
        </Button>
      </form>

      <p class="text-center text-xs text-muted-foreground">
        ¿Ya tienes cuenta?
        <Link href="/login" class="font-medium text-primary hover:underline">Iniciar sesión</Link>
      </p>
    </div>
  </AccesoLayout>
</template>
