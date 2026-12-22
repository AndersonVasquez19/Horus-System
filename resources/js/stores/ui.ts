import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useUiStore = defineStore('ui', () => {
  const sidebarPlegada = ref<boolean>(
    typeof window !== 'undefined' && window.localStorage.getItem('horus_sidebar') === 'plegada'
  );
  const sidebarMovilAbierta = ref(false);
  const paletaAbierta = ref(false);

  function toggleSidebar() {
    sidebarPlegada.value = !sidebarPlegada.value;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('horus_sidebar', sidebarPlegada.value ? 'plegada' : 'expandida');
    }
  }

  return {
    sidebarPlegada,
    sidebarMovilAbierta,
    paletaAbierta,
    toggleSidebar,
  };
});
