<script setup lang="ts">
import { Head, Link, useForm } from '@inertiajs/vue3';
import AccesoLayout from '@/layouts/AccesoLayout.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Label from '@/components/ui/Label.vue';

const form = useForm({
  email: '',
  password: '',
  remember: false,
});

const enviar = () => {
  form.post('/login', { onFinish: () => form.reset('password') });
};
</script>

<template>
  <Head title="Iniciar sesión" />
  <AccesoLayout>
    <div class="space-y-6">
      <div>
        <h1 class="text-xl font-semibold text-foreground">Iniciar sesión</h1>
        <p class="text-sm text-muted-foreground mt-1">Ingresa tus credenciales para acceder a tu cuenta.</p>
      </div>

      <form class="space-y-4" @submit.prevent="enviar">
        <div class="space-y-1.5">
          <Label for="email">Correo electrónico</Label>
          <Input id="email" v-model="form.email" type="email" autocomplete="email" required />
          <p v-if="form.errors.email" class="text-xs text-danger-fg">{{ form.errors.email }}</p>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label for="password">Contraseña</Label>
            <Link href="/recuperar-contrasena" class="text-xs text-primary hover:underline">¿La olvidaste?</Link>
          </div>
          <Input id="password" v-model="form.password" type="password" autocomplete="current-password" required />
          <p v-if="form.errors.password" class="text-xs text-danger-fg">{{ form.errors.password }}</p>
        </div>

        <label class="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <input v-model="form.remember" type="checkbox" class="rounded border-input accent-primary" />
          Mantener sesión iniciada
        </label>

        <Button type="submit" :disabled="form.processing" class="w-full">
          {{ form.processing ? 'Ingresando...' : 'Ingresar' }}
        </Button>
      </form>

      <p class="text-center text-xs text-muted-foreground">
        ¿No tienes cuenta?
        <Link href="/registro" class="font-medium text-primary hover:underline">Crear cuenta</Link>
      </p>
    </div>
  </AccesoLayout>
</template>
