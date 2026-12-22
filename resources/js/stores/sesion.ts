import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  estado: string;
  roles: string[];
  permissions: string[];
}

export const useSesionStore = defineStore('sesion', () => {
  const user = ref<AuthUser | null>(null);

  const autenticado = computed(() => user.value !== null);
  const esAdmin = computed(() => user.value?.roles.includes('admin') ?? false);

  function setUser(next: AuthUser | null) {
    user.value = next;
  }

  function puede(permiso: string): boolean {
    if (!user.value) return false;
    return user.value.permissions.includes(permiso);
  }

  function tieneRol(rol: string): boolean {
    if (!user.value) return false;
    return user.value.roles.includes(rol);
  }

  return { user, autenticado, esAdmin, setUser, puede, tieneRol };
});
