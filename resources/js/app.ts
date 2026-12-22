import { createApp, h, type DefineComponent } from 'vue';
import { createInertiaApp, router } from '@inertiajs/vue3';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { ZiggyVue } from 'ziggy-js';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { useSesionStore, type AuthUser } from '@/stores/sesion';

const appName = import.meta.env.VITE_APP_NAME || 'Horus Group';

createInertiaApp({
  title: (title) => (title ? `${title} | ${appName}` : appName),
  resolve: (name) =>
    resolvePageComponent(
      `./pages/${name}.vue`,
      import.meta.glob<DefineComponent>('./pages/**/*.vue')
    ),
  setup({ el, App, props, plugin }) {
    const pinia = createPinia();
    const app = createApp({ render: () => h(App, props) })
      .use(plugin)
      .use(pinia)
      .use(VueQueryPlugin)
      .use(ZiggyVue);

    const sesion = useSesionStore(pinia);
    sesion.setUser((props.initialPage.props.auth as { user: AuthUser | null } | undefined)?.user ?? null);

    router.on('navigate', (event) => {
      sesion.setUser((event.detail.page.props.auth as { user: AuthUser | null } | undefined)?.user ?? null);
    });

    app.mount(el);
  },
  progress: {
    color: '#1b4469',
    showSpinner: false,
  },
});
