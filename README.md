# Horus System v2 — Monolito Laravel 13 + Inertia.js v2 + Vue 3

Plataforma unificada de **Horus Group SRL** (Cajamarca, Perú): web pública institucional («Tejido cajamarquino»), verificación pública de certificados por QR y panel académico administrativo («El tablero de cupos»).

## Stack

- **Backend:** PHP 8.3+ · Laravel 13 · Laravel Sanctum (cookies HttpOnly stateful) · Inertia.js v2 · Spatie Permission
- **Frontend:** Vue 3 · TypeScript · Vite 6 · Tailwind CSS v4 · Reka UI · shadcn-vue · Pinia · TanStack Vue Query
- **Integraciones:** Resend (correos + webhook Svix), Decolecta/RENIEC (consulta DNI), Dompdf (PDF), PhpSpreadsheet (Excel seguro), `chillerlan/php-qrcode` (QR), WhatsApp (`wa.me` + adaptador Cloud API opcional)
- **Base de datos:** PostgreSQL (o SQLite en desarrollo local) — esquema consolidado desde cero

## Puesta en marcha local

```powershell
# 1. Instalar dependencias
php composer.phar install
pnpm install

# 2. Configurar entorno
copy .env.example .env
php artisan key:generate

# 3. Migrar y sembrar roles y métodos de pago
php artisan migrate --seed

# 4. Crear usuario administrador
php artisan horus:crear-usuario "Admin Horus" "admin@horusgroupsrl.com" "TuClaveSegura123!" --role=admin

# 5. Enlace simbólico de imágenes públicas de cursos
php artisan storage:link

# 6. Levantar backend + frontend (un solo comando, origen único http://127.0.0.1:8000)
.\scripts\dev.ps1
# (o también: pnpm run dev:all | php composer.phar dev | .\scripts\dev.ps1 -WithQueue -OpenBrowser)
```

## Calidad

```powershell
vendor/bin/phpstan analyse --no-progress   # nivel 9
vendor/bin/pint --test
php artisan test --compact                 # Pest 4 (SQLite :memory:)
pnpm run typecheck
pnpm run lint
pnpm run build
```

## Rama y respaldo

El estado anterior (monorepo Next.js + FastAPI chatbot + 106 migraciones + suite de tests histórica) permanece intacto en el tag local `backup/pre-v2-rewrite` (`main`).
