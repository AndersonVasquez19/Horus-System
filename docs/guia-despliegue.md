# Guía de despliegue (panel y sitio de Horus Group)

> **Estado:** guía de preparación, redactada a partir del código y de los documentos del repositorio. **No se ha probado en un servidor real.** Las comprobaciones locales (suite en SQLite, PHPStan, `npm test`, `npm run build`, `route:cache` y `view:cache`) no prueban PostgreSQL, concurrencia, correo real ni Horus AI. Este documento no concede autorización para aplicar nada: cada paso sobre una base real necesita la autorización expresa del propietario.

No duplica lo ya escrito; lo enlaza:

- Seguridad, secretos, CSP y sesiones: [`seguridad-l1.1.md`](seguridad-l1.1.md) (§8 y §9).
- Migraciones, correo con Resend y Libro de Reclamaciones: [`sprint-15-preparacion-integracion.md`](sprint-15-preparacion-integracion.md) (§8.4 es la lista explícita de migraciones).
- Operación de Horus AI: [`horus-ai-operacion.md`](horus-ai-operacion.md).
- Despliegue gestionado (web en Vercel; API, chatbot y PostgreSQL en Railway): [`despliegue-vercel-railway.md`](despliegue-vercel-railway.md).
- Registro de cambios del panel y migraciones aplicadas: [`auditoria-panel-2026-11.md`](auditoria-panel-2026-11.md).

## 1. Requisitos

| Componente | Detalle |
| --- | --- |
| PHP | `^8.2` (se desarrolla y prueba con 8.4) con `dom`, `gd`, `mbstring`, `openssl`, `xml`, `zip` (la exportación de datos lo exige) y `pdo_pgsql`. Comprueba con `php composer.phar check-platform-reqs` (ver README) |
| Base de datos | PostgreSQL. SQLite solo sirve para pruebas |
| Node | **No hace falta en Laravel** (Blade y Vite se retiraron el 18/11/2026). Solo `apps/web` (Next.js) lo usa, con pnpm: `pnpm install --frozen-lockfile`, `pnpm run build` y `next start` |
| Procesos | Servidor web sobre `public/`, cron del scheduler y un worker de cola (ver §4) |

## 2. Variables de entorno

`.env.example` es una plantilla de desarrollo, no de producción. El `.env` real queda **fuera del repositorio**. Nunca ejecutes `php artisan key:generate` en una instalación existente: invalida los datos cifrados y las sesiones.

| Variable | Valor en producción |
| --- | --- |
| `APP_ENV`, `APP_DEBUG` | `production`, `false` |
| `APP_URL` | URL pública con `https` |
| `APP_KEY`, `JWT_SECRET` | Propios; `JWT_SECRET` de al menos 32 bytes |
| `DB_*` | Conexión PostgreSQL con un usuario sin privilegios de superusuario |
| `SESSION_DRIVER` | `database` (la revocación de sesiones solo funciona con este controlador) |
| `SESSION_SECURE_COOKIE` | `true` |
| `TRUSTED_PROXIES` | IPs del balanceador, separadas por comas, si hay proxy |
| `QUEUE_CONNECTION` | Cola asíncrona (`database`); el correo de matrículas rechaza `sync` |
| `LOG_STACK` | `daily` |
| `HORUS_WEB_URL` | **Obligatoria.** URL pública de `apps/web` con `https`, sin barra final. Se usa en el enlace de recuperación de contraseña, en `redirectGuestsTo` y en el botón de las páginas de error. Sin ella no hay recuperación de contraseña |
| `HORUS_WEB_SERVICE_TOKEN` | 32 caracteres o más, **idéntico** en Laravel y en `apps/web`. Sin él, `/api/public/v1/*` y `/api/panel/v1/*` responden 404 |
| `CSP_MODE` | `report-only` al inicio; pasar a `enforce` solo con el procedimiento de `seguridad-l1.1.md` |
| `MATRICULA_MAIL_ENABLED`, `RESEND_API_KEY`, `MAIL_FROM_*` | Apagado por defecto; ver sprint 15 antes de activar |
| `HORUS_ADVISOR_*` | Apagado por defecto; ver `horus-ai-operacion.md` |

Tras cambiar el entorno con cachés activas: `php artisan config:clear` y luego `php artisan config:cache`.

**Valores que decide el propietario (no se versionan ni se tocan desde el repositorio):** `SESSION_SECURE_COOKIE=true`, `SESSION_DOMAIN` (vacío = host-only; no lo fijes si usas el prefijo `__Host-`), `TRUSTED_PROXIES` (IPs reales del balanceador) y `HORUS_WEB_ORIGIN` (origen exacto de `apps/web`, con `https`).

**`apps/web` (BFF), desde el 14/11/2026:** en producción el navegador recibe la cookie de sesión como `__Host-horus-sesion` (solo se acepta con `Secure`, `Path=/` y sin `Domain`), distinta de la cookie de Laravel (`HORUS_SESSION_COOKIE`, por defecto `laravel-session`), que el BFF sigue usando hacia Laravel. `HORUS_BROWSER_COOKIE` fija otro nombre. **Efecto del primer despliegue:** las sesiones abiertas con el nombre anterior dejan de reconocerse y los usuarios deben iniciar sesión de nuevo; el BFF retira la cookie antigua al cerrar sesión. Exige HTTPS de extremo a extremo hasta el navegador (el prefijo no funciona sobre http). La CSP del panel fija `frame-ancestors`, `object-src`, `base-uri` y `form-action`; no incluye `script-src` con nonces (ver `fase-5-1-multimedia-y-produccion.md`).

## 3. Orden de despliegue

1. **Antes de empezar:** copia verificable de la base de datos (el panel de «Respaldo» exporta tablas minimizadas y **no** es una copia de seguridad), revisar `php artisan migrate:status` y confirmar que existe el rol `admin`.
2. `php artisan down` y detener workers y scheduler.
3. Actualizar el código (`git pull` o el artefacto que se use).
4. `composer install --no-dev --optimize-autoloader --no-interaction`.
5. (Sin paso de Node en Laravel.) Compila y reinicia `apps/web` por separado: `pnpm install --frozen-lockfile && pnpm run build` dentro de `apps/web`.
6. **Migraciones, con `--path` por prudencia.** El 13/11/2026 se eliminaron `2026_10_28_000022` (verificación de registro), `000035` y `000036` (solicitudes de matrícula) con su código; ya no hay migraciones apartadas ni pendientes por decisión del propietario, y aun así, en una base real aplica una a una, en orden, las que muestre `migrate:status` como pendientes, con `php artisan migrate --force --path=database/migrations/<archivo>.php`. Recientes y su efecto:

   | Migración | Efecto |
   | --- | --- |
   | `2026_11_10_000037` | Índices de consultas del panel |
   | `2026_11_10_000038` | Crea `notificacion_lecturas` (lectura por usuario de las generales) |
   | `2026_11_10_000039` | **Solo PostgreSQL.** `CHECK` de `estado`/`modalidad` en `estudiantes`, `cursos`, `matriculas` y `curso_publicaciones`. Comprueba antes los datos y se detiene si alguno queda fuera del conjunto. Toma `ACCESS EXCLUSIVE` mientras valida cada tabla: ventana de poco uso y copia reciente. `down()` borra las restricciones |
   | `2026_11_10_000040` | **Solo PostgreSQL. Aplicada en `horus_group` el 10/11/2026; falta en otros entornos.** Pasa `matriculas.estudiante_id` y `curso_id` de `ON DELETE CASCADE` a `RESTRICT` (no toca datos; `matricula_notifications` sigue en `CASCADE`). Bloqueo breve en `matriculas` y la tabla padre: copia reciente y `--path`. `down()` restaura `CASCADE` |

   Las migraciones de permisos o integridad (`000012`, `000013`, `000021`) se aplican con revisión previa y copia reciente. Tras ellas: `php artisan permission:cache-reset`.
7. `php artisan config:cache && php artisan route:cache`. No uses `view:cache` por costumbre: Laravel ya no tiene vistas de interfaz (solo PDF, correos y páginas de error).
8. `php artisan queue:restart` (reinicia los workers con el código nuevo).
9. `php artisan up`.

## 4. Procesos permanentes

| Proceso | Comando | Nota |
| --- | --- | --- |
| Scheduler | cron cada minuto: `* * * * * cd /ruta && php artisan schedule:run` | Ejecuta `horus:matriculas-notificar` (cada minuto), `horus:reclamaciones-vencimientos` (08:00 de Lima) y, si `horus-ops` está activo, la sincronización de Horus AI |
| Worker de cola | `php artisan queue:work <conexión> --queue=<cola>` bajo un supervisor (systemd, Supervisor) | Necesario para el correo de bienvenida y para la sincronización de Horus AI; los reintentos los define cada job. Con `MATRICULA_MAIL_ENABLED=false` no envía correo |

## 5. Verificación posterior

1. `GET /up` responde 200.
2. Inicio de sesión del panel (en Next), listado de matrículas y la campana de notificaciones. Descargar un reporte PDF y uno Excel.
3. Una exportación desde su botón (son `POST` con CSRF) y comprobar que queda el registro de auditoría correspondiente.
4. `php artisan migrate:status` sin pendientes. Las antiguas `000022`, `000035` y `000036` se eliminaron el 13/11/2026 y no existen.
5. `php artisan schedule:list` muestra las tareas esperadas.
6. Revisar `storage/logs` en busca de errores nuevos.

### Mapa de rutas: Next.js y Laravel

Desde el 18/11/2026 Laravel no sirve páginas. En el dominio público, el servidor web o balanceador debe repartir así (no hay receta probada: validar antes de publicar):

| Ruta | Destino |
| --- | --- |
| `/up` | Laravel (salud) |
| `/api/auth/*`, `/api/panel/v1/*`, `/api/public/v1/*` | Laravel. Las dos últimas solo las llama el BFF de `apps/web` (servidor a servidor, con `X-Horus-Web-Token`); no hace falta exponerlas al navegador |
| `/storage/*` y `/assets/images/*` | Laravel (`public/`): imágenes del catálogo |
| Todo lo demás (`/`, `/login`, `/registro`, `/admin/*`, `/tecnologias/*`, `/legales/*`, …) | Next.js (`apps/web`) |

Los enlaces antiguos de Blade (`/admin/matriculas`, `/libro-reclamaciones`, `/register`, `/forgot-password`, …) los redirige Next con 307. Los correos de recuperación emitidos antes del cambio (`/reset-password/{token}`) dejan de funcionar; caducan en una hora.

## 6. Reversa

- **Código:** volver al commit anterior, repetir los pasos 4 a 9 (y recompilar `apps/web`).
- **Migraciones:** `000037` y `000038` tienen `down()` (borran el índice y la tabla; los avisos generales vuelven a considerarse leídos o no según su columna `leida`). Las de permisos y las de integridad **no se revierten a ciegas**: restaura la copia previa. No reintentes una migración fallida sin leer el mensaje.
- **CSP:** `CSP_MODE=report-only` (o `off`) y `config:clear`.

## 7. Lo que esta guía no cubre

- Una receta probada de servidor web, TLS, firewall o balanceador.
- Respaldo programado de PostgreSQL (`pg_dump`) y su retención: es una decisión pendiente del propietario.
- Monitorización y alertas.
- La activación de Resend, del Libro de Reclamaciones y de Horus AI, que tienen procedimientos propios en los documentos enlazados.
