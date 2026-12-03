# Actualización a Laravel 13 (03/12/2026)

Autorizada por el propietario (plan maestro: pnpm, Vitest, Laravel 13). Alcance: `apps/api`.

## Por qué también era urgente

`composer audit` sobre Laravel 12.70.1 encontró **17 avisos de seguridad de `laravel/framework`** (uno de severidad alta: denegación de
servicio con un cuerpo JSON manipulado) y otros en `symfony/*`. Varios afectaban a este proyecto: el salto de la protección de asignación
masiva de Eloquent, la suplantación de IP en `TrustProxies` y varios saltos de reglas de validación. Las versiones 13.0 a 13.42 también
estaban afectadas; **13.45.0 no tiene avisos**. Tras la actualización, `composer audit` informa «No security vulnerability advisories found».

## Versiones

| Paquete | Antes | Ahora |
| --- | --- | --- |
| `laravel/framework` | 12.70.1 (`^12.0`) | 13.45.0 (`^13.45`) |
| `php` (requisito) | `^8.2` | `^8.3` (local, CI y Railway usan 8.4) |
| `laravel/tinker` | 2.11 | 3.2 |
| `pestphp/pest` / plugin Laravel | 3.8.7 / 3.2 | 4.7.8 / 4.1 |
| `phpunit/phpunit` | 11.5.56 (tope `<11.5.57` por Pest 3) | 12.x (tope retirado) |
| `guzzlehttp/guzzle` (transitivo) | 7.x | 8.6.2 |
| `spatie/laravel-permission` | 6.25 | sin cambios (compatible); el salto a 8.x queda para otra tarea |

## Cambios de código

- **CSRF:** el grupo `web` usa `PreventRequestForgery` (`ValidateCsrfToken` queda como alias obsoleto). `PanelApiTestCase::exigirCsrf()`
  sustituye ahora esa clase; con el alias, las pruebas de 419 dejaban de comprobar el CSRF (fallaban, no pasaban en silencio). El
  middleware nuevo acepta además `Sec-Fetch-Site: same-origin`; el BFF de `apps/web` no reenvía esa cabecera, así que Laravel sigue
  exigiendo el token de la sesión igual que antes.
- **Guzzle 8 (producción):** `HorusAdvisorClient::causaDeExcepcion()` leía `ConnectException::getHandlerContext()['errno'] === 28`, que
  ya no existe; un tiempo agotado de Horus AI habría lanzado un error en vez de clasificarse. Ahora reconoce
  `ConnectTimeoutException`, `NetworkTimeoutException` y `ResponseTimeoutException`.
- **SQL literal:** Laravel 13 tipa `selectRaw`, `havingRaw` y `orWhereRaw` como `literal-string`. `ResumenAcademico::centimos()` y
  `fechaSql()` declaran `literal-string`; `BusquedaLike::contiene()` exige `list<literal-string>` en las columnas (antes solo lo decía
  un comentario) y las usa sin `wrap()`: son identificadores del código en minúsculas y no reservados. El término buscado sigue viajando
  como parámetro.
- **Salvaguarda PostgreSQL:** `config()->all()` es `array<string, mixed>`; `PostgresTestGuard::assertConfiguration()` lee cada sección
  con `seccion()`, que trata todo lo que no sea un arreglo como vacío (falla cerrada).
- **Traducciones:** `lang/es/validation.php` añade las reglas nuevas `array_keys` y `base64`.
- **Sin cambios necesarios** (revisados contra la guía oficial): sesión (`session.serialization` sigue siendo `php` por defecto, no se
  invalidan sesiones), caché (`serializable_classes` sin definir no restringe), prefijos de caché y Redis (definidos en `config/`),
  eventos de cola, `upsert`, `boot()` de modelos y helpers `array_first`/`array_last`.

## Pruebas

- PHPUnit 12 avisa de los `createMock` sin expectativas: se cambiaron a `createStub` solo los que no tienen ninguna (si alguno la tenía
  en otra función, la prueba fallaba de forma visible y se dejó como mock). Los mocks con `expects($this->never())`, que son garantías
  de seguridad, se conservan.
- `assertEqualsCanonicalizing` compara también las claves en PHPUnit 12 (`AuditoriaAcademicaTest`).
- El listener de salida de `queue:work` consulta más métodos del `Job` (`OperacionHorusTest`).

Resultado: 4299 pruebas en verde, 0 avisos, PHPStan nivel 9 sin errores. No se ejecutó la suite PostgreSQL aislada (requiere
autorización aparte).
