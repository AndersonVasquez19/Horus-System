<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Entrada;
use App\Support\FiltroPrivacidadChat;
use App\Support\IntencionesAsistente;
use GuzzleHttp\Exception\ConnectTimeoutException;
use GuzzleHttp\Exception\NetworkTimeoutException;
use GuzzleHttp\Exception\ResponseTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Psr\Http\Message\ResponseInterface;
use RuntimeException;
use Throwable;

/** @phpstan-type ReferenciaRecomendada array{id: string, title: string, url_path: string|null, reason?: string} */
class HorusAdvisorClient
{
    /** @var list<string> Identificadores públicos validados; nunca texto de una conversación. */
    private array $focoConversacional = [];

    /** @return list<string> */
    public function focoConversacional(): array
    {
        return $this->focoConversacional;
    }

    /** @var array<string, mixed> Estado estructurado que devolvió Horus AI (vocabulario cerrado; nunca texto del usuario). */
    private array $estadoConversacional = [];

    /** Claves del estado conversacional y su forma (contrato de ConversationState de Horus AI). */
    private const ESTADO_LISTAS = ['topics' => 8, 'objectives' => 8];

    private const ESTADO_CLAVES = ['level' => 'desconocido', 'modality' => 'cualquiera', 'audience' => 'desconocido'];

    private const ESTADO_EDADES = ['profile_age', 'cue_age', 'focus_age'];

    /** Turnos que un dato del estado sigue vigente menos uno (Horus AI: MAX_CONTEXT_TURNS = 5, edades de 0 a 4). */
    private const ESTADO_EDAD_MAXIMA = 4;

    /** @return array<string, mixed> */
    public function estadoConversacional(): array
    {
        return $this->estadoConversacional;
    }

    /**
     * Seguimiento por frases en PHP. Con estado conversacional, Horus AI ya resuelve «¿cuánto dura?» o «¿y eso es
     * virtual?» sobre el tema anterior; aquí solo quedan «sí» y «la primera/la segunda» (elegir entre opciones).
     *
     * @param  list<string>  $foco
     */
    public function resolverSeguimiento(string $mensaje, array $foco, bool $conEstado = false): string
    {
        $normalizado = trim(preg_replace('/[¿?¡!.,;:]+/u', ' ', $this->normalizar($mensaje)) ?? '');
        $normalizado = preg_replace('/\s+/u', ' ', $normalizado) ?? '';
        $afirmacion = in_array($normalizado, ['si', 'si por favor', 'claro', 'correcto', 'exacto', 'eso', 'esa', 'ese', 'ese curso', 'esa capacitacion', 'ese servicio'], true);
        $referencia = ! $conEstado && preg_match(
            '/\A(?:y |pero |entonces |osea )?(?:mas detalles|dame detalles|detalles|mas info(?:rmacion)?|info(?:rmacion)?|de que trata|que es|resumen|temario|que incluye|que contiene|que abarca|que cubre|que (?:se )?aprende|que tipos(?: hay| tienen)?|cuales son|cuanto cuesta|cuanto vale|cuanto sale|cuanto dura|cuando (?:empieza|inicia)|hasta cuando(?: es| esta| dura)?|donde(?: es| queda)?|como (?:me )?(?:matriculo|inscribo)|como se (?:matricula|inscribe)|(?:(?:cual es |que )?(?:el |la |su )?)?(?:precio|costo|valor|modalidad|horario|duracion|requisitos|vigencia|inscripcion|matricula|ubicacion)|a que hora(?: es)?|que dias(?: es)?|es (?:virtual|presencial|semipresencial|online|hibrido)(?: o (?:virtual|presencial|semipresencial|online))?|(?:de |sobre )?(?:ese|esa|eso|el|la) (?:curso|capacitacion|servicio))\z/u',
            $normalizado,
        ) === 1;
        $opcion = match ($normalizado) {
            'la primera', 'primera opcion', 'el primero', 'primer curso' => 0,
            'la segunda', 'segunda opcion', 'el segundo', 'segundo curso' => 1,
            'la tercera', 'tercera opcion', 'el tercero', 'tercer curso' => 2,
            'la cuarta', 'cuarta opcion', 'el cuarto', 'cuarto curso' => 3,
            'el ultimo', 'la ultima', 'ultimo curso', 'ultima opcion' => -1,
            default => null,
        };
        if ((! $afirmacion && ! $referencia && $opcion === null) || count($foco) > 2 || $foco === []) {
            return $mensaje;
        }
        if ($foco === ['cat_listado_formacion'] && $opcion !== null) {
            $titulo = $this->tituloDeCursoListado($opcion);

            return $titulo === null ? $mensaje : 'Información sobre '.$titulo;
        }
        if (count($foco) !== 1 && $opcion === null) {
            return $mensaje;
        }
        $id = $opcion === -1 ? ($foco[count($foco) - 1] ?? null) : ($foco[$opcion ?? 0] ?? null);
        if (! is_string($id)) {
            return $mensaje;
        }
        $titulo = $this->tituloDeFoco($id);
        if ($titulo === null) {
            return $mensaje;
        }

        return $afirmacion || $opcion !== null ? 'Información sobre '.$titulo : $mensaje.' de '.$titulo;
    }

    private function tituloDeCursoListado(int $indice): ?string
    {
        $cursos = array_values(array_filter(
            $this->fuentesDelMensaje(),
            static fn (array $f, string $k): bool => str_starts_with($k, 'cat_curso:') || str_starts_with($k, 'cat_curso_'),
            ARRAY_FILTER_USE_BOTH,
        ));
        if ($indice === -1) {
            return $cursos === [] ? null : $cursos[count($cursos) - 1]['title'];
        }

        return $cursos[$indice]['title'] ?? null;
    }

    private function tituloDeFoco(string $id): ?string
    {
        if (str_starts_with($id, 'cat_')) {
            $fuentes = $this->fuentesDelMensaje();
            if ($id === 'cat_listado_formacion') {
                $cursos = array_values(array_filter(
                    $fuentes,
                    static fn (array $f, string $k): bool => str_starts_with($k, 'cat_curso:') || str_starts_with($k, 'cat_curso_'),
                    ARRAY_FILTER_USE_BOTH,
                ));
                if (count($cursos) === 1) {
                    return $cursos[0]['title'];
                }
            }

            return $fuentes[$id]['title'] ?? null;
        }

        return self::conocimiento()['porId'][$id]['title'] ?? null;
    }

    /**
     * Fichas del catálogo ya construidas en el mensaje en curso, con la versión esperada con que se obtuvieron.
     * Construirlas cuesta (consulta, permisos, privacidad y firma: ~28 ms con 50 fichas, ~165 ms con 500), y un mismo
     * mensaje puede necesitarlas dos veces (seguimiento con «sí»/«la primera» y validación de la respuesta). Nunca se
     * conservan entre mensajes: una ficha retirada deja de citarse en el mensaje siguiente.
     *
     * @var array{version: mixed, fuentes: array<string, array{title: string, url_path: string|null, answer: string, fragments?: list<string>}>}|null
     */
    private ?array $fuentesMensaje = null;

    /**
     * Versión esperada del catálogo, leída una sola vez por mensaje: antes se consultaba la caché (la base de datos en
     * producción) hasta cuatro veces por mensaje. Se descarta con las fichas al empezar y al terminar cada consulta.
     */
    private bool $versionLeida = false;

    private mixed $versionMensaje = null;

    /** Inicio de un mensaje del visitante: descarta las fichas y la versión memorizadas del anterior. */
    public function iniciarMensaje(): void
    {
        $this->fuentesMensaje = null;
        $this->versionLeida = false;
        $this->versionMensaje = null;
    }

    public function versionCatalogoEsperada(): mixed
    {
        if (! $this->versionLeida) {
            $this->versionMensaje = Cache::get(Entrada::texto(config('horus-catalog.expected_version_cache_key', 'horus-ai.catalog.expected-version')));
            $this->versionLeida = true;
        }

        return $this->versionMensaje;
    }

    /** @return array<string, array{title: string, url_path: string|null, answer: string, fragments?: list<string>}> */
    private function fuentesDelMensaje(): array
    {
        $version = $this->versionCatalogoEsperada();
        if ($this->fuentesMensaje === null || $this->fuentesMensaje['version'] !== $version) {
            $this->fuentesMensaje = ['version' => $version, 'fuentes' => app(FuentesCatalogoAdvisor::class)->conVersionEsperada($version)->actuales()];
        }

        return $this->fuentesMensaje['fuentes'];
    }

    private ?string $motivoContingencia = null;

    /** Categoría fija del último fallo técnico (nunca el mensaje de una excepción ni texto del usuario). */
    private ?string $causaFallo = null;

    /** Subcausa categórica cerrada cuando `causaFallo === 'validacion'` (diagnóstico sin PII). */
    private ?string $subcausaValidacion = null;

    private ?int $latenciaMs = null;

    /** Identificador aleatorio de la consulta en curso, común con Horus AI; no deriva de la sesión ni del mensaje. */
    private ?string $consultaId = null;

    /** Motor de la última respuesta aceptada: local, interprete, gemini, gemini_cache, azure, azure_cache o local_por_rechazo. */
    private ?string $motor = null;

    /** Intención de la última respuesta aceptada (vocabulario cerrado), solo para las métricas del registro. */
    private ?string $intencion = null;

    /** Valores de `generator` que marcan una redacción generativa (trae `fallback` local). */
    private const MOTORES_GENERATIVOS = ['gemini', 'gemini_cache', 'azure', 'azure_cache'];

    private const CLAVE_FALLOS = 'horus-advisor.circuito.fallos';

    private const CLAVE_ABIERTO = 'horus-advisor.circuito.abierto';

    private const MENSAJE_EXCESIVA = 'Respuesta excesiva.';

    /** Causas de transporte que cuentan para abrir el circuito. */
    private const CAUSAS_TRANSPORTE = ['conexion', 'tiempo_agotado', 'http_5xx'];

    /** Hosts que nunca se aceptan aunque se configuren: metadatos de nube y loopback por nombre. */
    private const HOSTS_PROHIBIDOS = ['localhost', 'metadata', 'metadata.google.internal', 'instance-data'];

    /** @var array<string, array{title: string, url_path: string|null, answer: string, fragments?: list<string>}> */
    private array $fuentesCatalogo = [];

    public function motivoContingencia(): ?string
    {
        return $this->motivoContingencia;
    }

    public function causaFallo(): ?string
    {
        return $this->causaFallo;
    }

    public function subcausaValidacion(): ?string
    {
        return $this->subcausaValidacion;
    }

    public function latenciaMs(): ?int
    {
        return $this->latenciaMs;
    }

    public function intencionDetectada(): ?string
    {
        return $this->intencion;
    }

    public function consultaId(): ?string
    {
        return $this->consultaId;
    }

    public function motorRespuesta(): ?string
    {
        return $this->motor;
    }

    /** Revalidación actual de una respuesta de caché autenticada por el intermediario.
     *
     * @param  array<mixed>  $reply
     *
     * @phpstan-assert-if-true array{respuesta: string, intent: string|null, fuente: string, recomendaciones?: list<ReferenciaRecomendada>, enlaces?: list<string>, sugerencias?: list<string>, miembros?: true} $reply
     */
    public function respuestaCacheValida(array $reply): bool
    {
        if (array_key_exists('miembros', $reply)) {
            if (($reply['fuente'] ?? null) !== 'advisor' || $reply['miembros'] !== true) {
                return false;
            }
            unset($reply['miembros']);
        }
        if (array_key_exists('sugerencias', $reply)) {
            // Solo las claves cerradas de siguiente paso, y solo en respuestas del asistente.
            if (($reply['fuente'] ?? null) !== 'advisor' || $this->sugerenciasValidas($reply['sugerencias']) !== $reply['sugerencias']
                || $reply['sugerencias'] === []) {
                return false;
            }
            unset($reply['sugerencias']);
        }
        if (array_key_exists('enlaces', $reply)) {
            // Solo secciones del sitio de la lista blanca, y solo en respuestas del asistente.
            if (($reply['fuente'] ?? null) !== 'advisor' || ! is_array($reply['enlaces']) || ! array_is_list($reply['enlaces'])
                || $reply['enlaces'] === [] || count($reply['enlaces']) > 3) {
                return false;
            }
            foreach ($reply['enlaces'] as $ruta) {
                if (! is_string($ruta) || $ruta === '/' || ! in_array($ruta, self::RUTAS_PUBLICAS, true)) {
                    return false;
                }
            }
            unset($reply['enlaces']);
        }
        if (! in_array(array_keys($reply), [['respuesta', 'intent', 'fuente'], ['respuesta', 'intent', 'fuente', 'recomendaciones']], true) || ! is_string($reply['respuesta'])
            || $reply['intent'] !== null || ! in_array($reply['fuente'], ['advisor', 'respaldo'], true)
            || trim($reply['respuesta']) === '' || mb_strlen($reply['respuesta']) > min(1800, Entrada::entero(config('chatbot.max_answer_chars', 1800)))) {
            return false;
        }
        if ($reply['fuente'] === 'respaldo') {
            return ! array_key_exists('recomendaciones', $reply)
                && in_array($reply['respuesta'], [AsistenteVirtualService::RESPUESTA_FALLBACK, AsistenteVirtualService::RESPUESTA_PRIVACIDAD], true);
        }
        if (array_key_exists('recomendaciones', $reply)) {
            $this->fuentesCatalogo = app(FuentesCatalogoAdvisor::class)->actuales();
            if (! is_array($reply['recomendaciones']) || ! array_is_list($reply['recomendaciones']) || count($reply['recomendaciones']) > 5) {
                return false;
            }
            $ids = [];
            foreach ($reply['recomendaciones'] as $referencia) {
                if (! is_array($referencia)
                    || ! in_array(array_keys($referencia), [['id', 'title', 'url_path'], ['id', 'title', 'url_path', 'reason']], true)
                    || ! $this->referenciaEditorialRecomendada($referencia) || in_array($referencia['id'], $ids, true)
                    || (array_key_exists('reason', $referencia) && (! is_string($referencia['reason']) || mb_strlen($referencia['reason']) > 180))) {
                    return false;
                }
                $ids[] = $referencia['id'];
            }
            // Misma comprobación de procedencia que la respuesta HTTP: texto editorial
            // exacto y vigente, sin HTML ni enlaces ajenos. No exime texto adicional.
            if ($reply['recomendaciones'] !== []
                && $this->esTextoVerificado(['answer' => $reply['respuesta'], 'sources' => $reply['recomendaciones']])) {
                return $this->enlacesDeTextoVerificado($reply['respuesta']);
            }
        }
        // Misma comprobación de procedencia que en respuestaValida(): texto exacto de conocimiento institucional
        // verificado (1 a 3 bloques separados por línea en blanco), p. ej. dirección pública, Ley N.° o vigencias.
        if ($this->esTextoInstitucionalVerificado($reply['respuesta'])) {
            return $this->enlacesDeTextoVerificado($reply['respuesta']);
        }
        $texto = $this->sinEntidadesVerificadas(str_ireplace(self::CANALES_OFICIALES_PUBLICOS, '', $reply['respuesta']));

        return ! $this->privacidad->contieneDatosPrivadosEnRespuesta($texto)
            && ! $this->privacidad->contieneDatosPersonales($texto)
            && $this->enlacesValidos($reply['respuesta']);
    }

    /** Siguientes pasos que Horus AI puede proponer; cada clave la traduce la interfaz a un botón. */
    public const SUGERENCIAS = ['schedule', 'modality', 'enrollment', 'details', 'compare', 'price', 'syllabus', 'certificate', 'recommend'];

    /**
     * Lista cerrada, sin repetidos y de hasta 4 elementos; cualquier otra cosa se descarta entera (nunca se corrige).
     *
     * @return list<string>
     */
    private function sugerenciasValidas(mixed $valor): array
    {
        if (! is_array($valor) || ! array_is_list($valor) || count($valor) > 4 || count(array_unique($valor)) !== count($valor)) {
            return [];
        }
        foreach ($valor as $clave) {
            if (! is_string($clave) || ! in_array($clave, self::SUGERENCIAS, true)) {
                return [];
            }
        }

        return $valor;
    }

    private const RUTAS_PUBLICAS = [
        '/',
        '/#convenios',
        '/quienes-somos',
        '/galeria',
        '/contactos',
        '/educacion/cursos',
        '/educacion/capacitaciones',
        '/educacion/asesoramiento',
        '/tecnologias/cableado-estructurado',
        '/tecnologias/camaras-seguridad',
        '/tecnologias/soporte-mantenimiento',
        '/legales/preguntas-frecuentes',
        '/legales/libro-reclamaciones',
        '/legales/politicas-devolucion',
        '/legales/politicas-privacidad',
        '/legales/politicas-cookies',
    ];

    public const CANALES_OFICIALES_PUBLICOS = [
        'https://wa.me/51972021374?text=Hola%2C%20deseo%20solicitar%20una%20cotizaci%C3%B3n',
        'https://wa.me/51972021374?text=Hola%2C%20deseo%20consultar%20sobre%20la%20matr%C3%ADcula',
        'https://wa.me/51972021374',
        '+51 972 021 374',
        'horusgroupcajamarca@gmail.com',
        '20611010977',
    ];

    public function __construct(
        private FiltroPrivacidadChat $privacidad = new FiltroPrivacidadChat,
        /** @var (\Closure(): float)|null Reloj monotónico sustituible en pruebas, en segundos. */
        private ?\Closure $reloj = null,
    ) {}

    private function ahora(): float
    {
        return $this->reloj === null ? hrtime(true) / 1_000_000_000 : ($this->reloj)();
    }

    /**
     * @param  array<string, mixed>  $estado  estado devuelto por Horus AI en el turno anterior (ya validado al recibirlo)
     * @return array{respuesta: string, intent: null, fuente: string, recomendaciones?: list<ReferenciaRecomendada>, enlaces?: list<string>, sugerencias?: list<string>, miembros?: true}|null
     */
    public function orientar(string $mensajeOIntent, ?string $mensaje = null, array $estado = []): ?array
    {
        $this->focoConversacional = [];
        $this->estadoConversacional = [];
        $mensajeLimpio = trim($mensaje ?? $mensajeOIntent);
        $this->motivoContingencia = null;
        $this->causaFallo = null;
        $this->subcausaValidacion = null;
        $this->latenciaMs = null;
        $this->intencion = null;
        $this->consultaId = null;
        $this->motor = null;
        if (! config('horus-advisor.enabled')) {
            $this->motivoContingencia = 'deshabilitado';

            return null;
        }
        if ($this->privacidad->contieneDatosPersonales($mensajeLimpio)) {
            $this->motivoContingencia = 'privacidad';

            return null;
        }
        if ($this->esBloqueadoPorSeguridad($mensajeLimpio)) {
            $this->motivoContingencia = 'seguridad';

            return null;
        }
        $this->motivoContingencia = 'no_disponible';
        if (Cache::has(self::CLAVE_ABIERTO)) {
            // Horus AI falló seguido hace poco: contingencia inmediata en vez de esperar otro timeout.
            $this->causaFallo = 'circuito_abierto';

            return null;
        }
        $this->consultaId = bin2hex(random_bytes(16));
        $inicio = $this->ahora();
        // La latencia observada usa su propio reloj: no consume lecturas del reloj de presupuesto.
        $inicioMedicion = hrtime(true);
        try {
            return $this->consultarAsesor($mensajeLimpio, $inicio, $estado);
        } finally {
            $this->latenciaMs = intdiv(hrtime(true) - $inicioMedicion, 1_000_000);
            $this->registrarResultadoCircuito();
            // Las fichas y la versión memorizadas no sobreviven a la consulta (ni a llamadas directas a orientar()).
            $this->iniciarMensaje();
        }
    }

    /**
     * @param  array<string, mixed>  $estado
     * @return array{respuesta: string, intent: null, fuente: string, recomendaciones?: list<ReferenciaRecomendada>, enlaces?: list<string>, sugerencias?: list<string>, miembros?: true}|null
     */
    private function consultarAsesor(string $mensajeLimpio, float $inicio, array $estado): ?array
    {
        $ready = $this->solicitar('GET', '/ready', [], $inicio);
        $sincronizacion = (bool) config('horus-catalog.sync_enabled', false);
        $estadoCatalogoValido = ($ready['catalog'] ?? null) === 'none' && ! $sincronizacion;
        // Catálogo caducado (22/11/2026): Python sigue atendiendo con el conocimiento institucional y descarta
        // las fichas vencidas. Aquí se trata como catálogo vacío: toda respuesta que cite un curso se rechaza.
        $catalogoCaducado = ($ready['catalog'] ?? null) === 'stale';
        if ($catalogoCaducado) {
            $estadoCatalogoValido = true;
        }
        if (($ready['catalog'] ?? null) === 'loaded') {
            $versionActiva = $ready['catalog_version'] ?? null;
            $estadoCatalogoValido = is_string($versionActiva)
                && preg_match('/\\A[a-f0-9]{40}\\z/D', $versionActiva) === 1;
            if ($sincronizacion) {
                $esperada = $this->versionCatalogoEsperada();
                $estadoCatalogoValido = $estadoCatalogoValido && is_string($esperada)
                    && preg_match('/\\A[a-f0-9]{40}\\z/D', $esperada) === 1
                    && hash_equals($esperada, $versionActiva);
            }
        }
        if (($ready['status'] ?? null) !== 'ready' || ($ready['knowledge'] ?? null) !== 'loaded'
            || ($ready['auth'] ?? null) !== 'configured' || ! $estadoCatalogoValido
            || ! in_array($ready['semantic'] ?? null, ['loaded', 'loading', 'disabled', 'unavailable'], true)) {
            $this->causaFallo ??= 'no_listo';

            return null;
        }
        // Sin historial de texto: el contexto viaja como estado estructurado (solo si Horus AI lo devolvió antes).
        $payload = ['message' => $mensajeLimpio, 'history' => []];
        if ($estado !== []) {
            $payload['state'] = $estado;
        }
        $reply = $this->solicitar('POST', '/api/v1/chat', $payload, $inicio);
        if ($reply === null) {
            return null;
        }
        $this->fuentesCatalogo = $catalogoCaducado ? [] : $this->fuentesDelMensaje();
        $motor = in_array($reply['generator'] ?? null, self::MOTORES_GENERATIVOS, true) ? Entrada::texto($reply['generator']) : 'local';
        if (! $this->respuestaValida($reply)) {
            $respaldo = $motor === 'local' ? null : $this->respaldoAceptado($reply['fallback'] ?? null);
            if ($respaldo === null) {
                $this->motivoContingencia = 'respuesta_rechazada';
                $this->causaFallo = 'validacion';

                return null;
            }
            $reply = $respaldo;
            $motor = 'local_por_rechazo';
        }
        // El intérprete de Horus AI cambió la ficha (el texto sigue siendo verificado): se registra aparte para medirlo.
        if ($motor === 'local' && in_array($reply['interpreted'] ?? null, ['cambio', 'fuera_de_alcance'], true)) {
            $motor = 'interprete';
        }
        $this->motor = $motor;
        $this->motivoContingencia = null;
        $this->intencion = IntencionesAsistente::normalizar($reply['intent'] ?? null);
        $this->estadoConversacional = $this->estadoValido($reply['state'] ?? null);

        $contexto = $reply['context'] ?? null;
        $foco = ($reply['needs_clarification'] ?? false)
            ? (is_array($contexto) ? ($contexto['focus_ids'] ?? []) : [])
            : array_column(Entrada::lista($reply['sources']), 'id');
        if (is_array($foco) && array_is_list($foco) && count($foco) <= 2) {
            foreach ($foco as $id) {
                if (is_string($id) && (str_starts_with($id, 'cat_')
                    ? isset($this->fuentesCatalogo[$id]) : isset(self::conocimiento()['porId'][$id]))) {
                    $this->focoConversacional[] = $id;
                }
            }
        }

        $respuestaTexto = Entrada::texto($reply['answer']);
        $pregunta = $reply['clarification_question'] ?? null;
        if (($reply['needs_clarification'] ?? false) && is_string($pregunta) && trim($pregunta) !== '') {
            $respuestaTexto = trim($respuestaTexto)."\n\n".trim($pregunta);
        }

        $resultado = ['respuesta' => $respuestaTexto, 'intent' => null, 'fuente' => 'advisor'];
        $referencias = [];
        foreach (Entrada::lista($reply['recommendations']) as $recomendacion) {
            if (is_array($recomendacion) && in_array($recomendacion['kind'] ?? null, ['course', 'training_program', 'service'], true)
                && $this->referenciaEditorialRecomendada($recomendacion)
                && is_string($recomendacion['id'] ?? null) && is_string($recomendacion['title'] ?? null)) {
                $ruta = $recomendacion['url_path'] ?? null;
                $item = ['id' => $recomendacion['id'], 'title' => $recomendacion['title'], 'url_path' => is_string($ruta) ? $ruta : null];
                $razon = $recomendacion['reason'] ?? null;
                if (is_string($razon) && trim($razon) !== '' && mb_strlen(trim($razon)) <= 180
                    && ! str_starts_with(trim($razon), 'Lo que dice el contenido sobre tu consulta:')
                    && $this->enlacesValidos($razon)
                    && ! $this->privacidad->contieneDatosPrivadosEnRespuesta($this->sinEntidadesVerificadas($razon))) {
                    $item['reason'] = trim($razon);
                }
                $referencias[$recomendacion['id']] = $item;
            }
        }
        if ($referencias === []
            && ($reply['intent'] ?? null) === 'training_info'
            && array_column(Entrada::lista($reply['sources']), 'id') === ['cat_listado_formacion']
            && str_contains(Entrada::texto($reply['answer'] ?? ''), 'Modalidad:')) {
            $respuestaTexto = Entrada::texto($reply['answer'] ?? '');
            $cursosVigentes = array_filter(
                $this->fuentesCatalogo,
                static fn (array $f, string $k): bool => (str_starts_with($k, 'cat_curso:') || str_starts_with($k, 'cat_curso_'))
                    && $f['title'] !== ''
                    && str_contains($respuestaTexto, $f['title']),
                ARRAY_FILTER_USE_BOTH,
            );
            if ($cursosVigentes !== [] && count($cursosVigentes) <= 5) {
                foreach ($cursosVigentes as $idCurso => $fichaCurso) {
                    $referencias[$idCurso] = [
                        'id' => $idCurso,
                        'title' => $fichaCurso['title'],
                        'url_path' => $fichaCurso['url_path'],
                    ];
                }
            }
        }
        if ($referencias !== []) {
            $resultado['recomendaciones'] = array_values($referencias);
        }
        // Enlaces a secciones del sitio: salen de las fuentes ya validadas, no de rutas escritas en el texto.
        $enlaces = [];
        foreach (Entrada::lista($reply['sources'] ?? []) as $fuente) {
            $ruta = is_array($fuente) ? ($fuente['url_path'] ?? null) : null;
            if (is_string($ruta) && $ruta !== '/' && in_array($ruta, self::RUTAS_PUBLICAS, true)) {
                $enlaces[$ruta] = $ruta;
            }
        }
        if ($enlaces !== []) {
            $resultado['enlaces'] = array_values($enlaces);
        }
        // Siguientes pasos que propone el motor: claves de una lista cerrada, nunca texto (la interfaz las traduce).
        $sugerencias = $this->sugerenciasValidas($reply['suggestions'] ?? null);
        if ($sugerencias !== []) {
            $resultado['sugerencias'] = $sugerencias;
        }
        // Tarjetas públicas del equipo (Quiénes somos): solo cuando se cita la ficha verificada `empresa_equipo`.
        $fuentesIds = array_column(Entrada::lista($reply['sources'] ?? []), 'id');
        if (in_array('empresa_equipo', $fuentesIds, true)
            && ! ($reply['abstained'] ?? false)
            && ! ($reply['needs_clarification'] ?? false)) {
            $resultado['miembros'] = true;
        }

        return $resultado;
    }

    /**
     * Respuesta local que acompaña a una redacción rechazada. Pasa por la misma compuerta, sin excepciones; si tampoco
     * la supera, se conserva la subcausa del primer rechazo y el visitante recibe la contingencia.
     *
     * @return array<string, mixed>|null
     */
    private function respaldoAceptado(mixed $respaldo): ?array
    {
        $primera = $this->subcausaValidacion ?? 'sin_categoria';
        $this->subcausaValidacion = null;
        if (! is_array($respaldo) || array_is_list($respaldo) || ! $this->respuestaValida($mapa = Entrada::mapa($respaldo))) {
            $this->subcausaValidacion = $primera;

            return null;
        }
        $this->subcausaValidacion = null;
        Log::info('chatbot.redaccion_descartada', ['rid' => $this->consultaId, 'subcausa' => $primera]);

        return $mapa;
    }

    /** Solo referencias editoriales actuales; nunca listados sintéticos ni registros administrativos.
     *
     * @param  array<mixed>  $referencia
     */
    private function referenciaEditorialRecomendada(array $referencia): bool
    {
        return is_string($referencia['id'] ?? null)
            && preg_match('/\Acat_(?:curso|servicio)_/', $referencia['id']) === 1
            && isset($this->fuentesCatalogo[$referencia['id']])
            && $this->referenciaValida($referencia)
            && (($referencia['url_path'] ?? null) === null || in_array($referencia['url_path'], self::RUTAS_PUBLICAS, true));
    }

    /**
     * Estado conversacional de Horus AI reducido a su forma permitida. Cualquier desviación (clave ajena, texto con
     * espacios, lista larga, registro desconocido) lo descarta entero: es preferible perder contexto que guardar algo
     * que no sea vocabulario cerrado. Los registros citados deben existir en el conocimiento o en el catálogo vigente.
     *
     * @return array<string, mixed>
     */
    private function estadoValido(mixed $estado): array
    {
        if (! is_array($estado) || array_is_list($estado)) {
            return [];
        }
        $permitidas = [...array_keys(self::ESTADO_LISTAS), ...array_keys(self::ESTADO_CLAVES), ...self::ESTADO_EDADES,
            'goal', 'focus_ids', 'out_of_scope', 'quote', 'enrollment', 'office_day'];
        if (array_diff(array_keys($estado), $permitidas) !== []) {
            return [];
        }
        $clave = static fn (mixed $v): bool => is_string($v) && preg_match('/\A[a-z0-9_]{1,40}\z/D', $v) === 1;
        $limpio = [];
        foreach (self::ESTADO_LISTAS as $campo => $maximo) {
            $valor = $estado[$campo] ?? [];
            if (! is_array($valor) || ! array_is_list($valor) || count($valor) > $maximo || array_filter($valor, $clave) !== $valor) {
                return [];
            }
            $limpio[$campo] = $valor;
        }
        foreach (self::ESTADO_CLAVES as $campo => $defecto) {
            $valor = $estado[$campo] ?? $defecto;
            if (! $clave($valor)) {
                return [];
            }
            $limpio[$campo] = $valor;
        }
        $limpio['goal'] = $estado['goal'] ?? 'unknown';
        if (! in_array($limpio['goal'], ['learn', 'service', 'unknown'], true)) {
            return [];
        }
        foreach (self::ESTADO_EDADES as $campo) {
            $valor = $estado[$campo] ?? null;
            if ($valor !== null && (! is_int($valor) || $valor < 0 || $valor > self::ESTADO_EDAD_MAXIMA)) {
                return [];
            }
            $limpio[$campo] = $valor;
        }
        $foco = $estado['focus_ids'] ?? [];
        if (! is_array($foco) || ! array_is_list($foco) || count($foco) > 2) {
            return [];
        }
        foreach ($foco as $id) {
            $conocido = is_string($id) && preg_match('/\A[a-z][a-z0-9_:.\-]{0,127}\z/D', $id) === 1
                && (str_starts_with($id, 'cat_') ? isset($this->fuentesCatalogo[$id]) : isset(self::conocimiento()['porId'][$id]));
            if (! $conocido) {
                return [];
            }
        }
        $limpio['focus_ids'] = $foco;
        foreach (['out_of_scope', 'quote', 'enrollment'] as $campo) {
            $valor = $estado[$campo] ?? false;
            if (! is_bool($valor)) {
                return [];
            }
            $limpio[$campo] = $valor;
        }
        $diaOficina = $estado['office_day'] ?? null;
        if ($diaOficina !== null && ! in_array($diaOficina, ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'], true)) {
            return [];
        }
        $limpio['office_day'] = $diaOficina;

        return $limpio;
    }

    /**
     * Validación en seco: no sincroniza ni publica. El llamador aporta un snapshot autorizado.
     *
     * @param  array<string, mixed>  $catalogo
     * @return array{valid: bool, signature: string, loaded: false}|null
     */
    public function validarCatalogo(array $catalogo): ?array
    {
        if (! config('horus-advisor.enabled')) {
            return null;
        }
        try {
            if (! app(FirmaCatalogoAdvisor::class)->verificar($catalogo)
                || strlen(json_encode($catalogo, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)) > 1048576) {
                return null;
            }
        } catch (\InvalidArgumentException|\JsonException) {
            return null;
        }
        $result = $this->solicitar('POST', '/api/v1/catalog/validate', $catalogo, $this->ahora());
        if ($result === null || ($result['valid'] ?? null) !== true || ($result['signature'] ?? null) !== 'valid'
            || ($result['loaded'] ?? null) !== false || ($result['errors'] ?? null) !== []) {
            return null;
        }

        return ['valid' => true, 'signature' => 'valid', 'loaded' => false];
    }

    /** @param array<string, mixed> $catalogo
     * @return array{accepted: true, applied: bool, catalog: 'loaded'|'pending', catalog_version: string}|null
     */
    public function sincronizarCatalogo(array $catalogo): ?array
    {
        if (! config('horus-advisor.enabled') || ! config('horus-catalog.sync_enabled', false)) {
            return null;
        }
        $version = $catalogo['catalog_version'] ?? null;
        try {
            if (! is_string($version) || preg_match('/\\A[a-f0-9]{40}\\z/D', $version) !== 1
                || ! app(FirmaCatalogoAdvisor::class)->verificar($catalogo)
                || strlen(json_encode($catalogo, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)) > 1048576) {
                return null;
            }
        } catch (\InvalidArgumentException|\JsonException) {
            return null;
        }
        $result = $this->solicitar('POST', '/api/v1/catalog/sync', $catalogo, $this->ahora(), Entrada::decimal(config('horus-catalog.sync_timeout', 25)));
        if ($result === null) {
            return $this->estadoSincronizacionCatalogo($version);
        }
        if (($result['accepted'] ?? null) !== true || ($result['catalog'] ?? null) !== 'loaded'
            || ($result['catalog_version'] ?? null) !== $version || ! is_bool($result['applied'] ?? null)) {
            return null;
        }

        return ['accepted' => true, 'applied' => $result['applied'], 'catalog' => 'loaded', 'catalog_version' => $version];
    }

    /** @return array{accepted: true, applied: bool, catalog: 'loaded'|'pending', catalog_version: string}|null */
    public function estadoSincronizacionCatalogo(string $version): ?array
    {
        if (! config('horus-advisor.enabled') || ! config('horus-catalog.sync_enabled', false)
            || preg_match('/\A[a-f0-9]{40}\z/D', $version) !== 1) {
            return null;
        }
        $estado = $this->solicitar('GET', '/ready', [], $this->ahora());
        if (($estado['auth'] ?? null) !== 'configured' || ($estado['knowledge'] ?? null) !== 'loaded') {
            return null;
        }
        if (($estado['status'] ?? null) === 'ready' && ($estado['catalog'] ?? null) === 'loaded'
            && ($estado['catalog_version'] ?? null) === $version) {
            return ['accepted' => true, 'applied' => false, 'catalog' => 'loaded', 'catalog_version' => $version];
        }
        if (($estado['status'] ?? null) === 'not_ready' && ($estado['catalog'] ?? null) === 'stale'
            && ($estado['catalog_pending_version'] ?? null) === $version) {
            return ['accepted' => true, 'applied' => false, 'catalog' => 'pending', 'catalog_version' => $version];
        }

        return null;
    }

    /** @param array<string, mixed> $payload
     * @return array<string, mixed>|null
     */
    private function solicitar(string $metodo, string $ruta, array $payload, float $inicio, ?float $presupuesto = null): ?array
    {
        $url = config('horus-advisor.url');
        $token = config('horus-advisor.token');
        if (! is_string($url) || ! $this->destinoPermitido($url) || ! is_string($token) || strlen($token) < 32
            || preg_match('/[\r\n]/', $token)) {
            $this->causaFallo = 'configuracion';

            return null;
        }
        $limiteTiempo = $presupuesto === null
            ? min(8.0, max(0.1, Entrada::decimal(config('horus-advisor.timeout', 2.5))))
            : min(30.0, max(0.1, $presupuesto));
        $restante = $limiteTiempo - ($this->ahora() - $inicio);
        if ($restante <= 0) {
            $this->causaFallo = 'tiempo_agotado';

            return null;
        }
        $limite = min(65536, max(1024, Entrada::entero(config('horus-advisor.max_response_bytes', 65536))));
        try {
            $cabeceras = ['X-Horus-Service-Token' => $token, 'Accept-Encoding' => 'identity'];
            if ($this->consultaId !== null) {
                $cabeceras['X-Horus-Request-Id'] = $this->consultaId;
            }
            $response = Http::acceptJson()->withHeaders($cabeceras)
                ->connectTimeout(min(0.5, max(0.05, Entrada::decimal(config('horus-advisor.connect_timeout', 0.4))), $restante))
                ->timeout($restante)->withOptions([
                    'allow_redirects' => false, 'proxy' => '', 'cookies' => false, 'decode_content' => false,
                    'on_headers' => static function (ResponseInterface $response) use ($limite): void {
                        if ((int) $response->getHeaderLine('Content-Length') > $limite
                            || ! in_array(strtolower($response->getHeaderLine('Content-Encoding')), ['', 'identity'], true)) {
                            throw new RuntimeException(self::MENSAJE_EXCESIVA);
                        }
                    },
                    'progress' => static function (float $total, float $recibidos) use ($limite): void {
                        if ($total > $limite || $recibidos > $limite) {
                            throw new RuntimeException(self::MENSAJE_EXCESIVA);
                        }
                    },
                ])->send($metodo, $url.$ruta, $metodo === 'POST' ? ['json' => $payload] : []);
            if (! $response->successful()) {
                $this->causaFallo = $response->serverError() ? 'http_5xx' : 'http_'.intdiv($response->status(), 100).'xx';

                return null;
            }
            if (strlen($response->body()) > $limite) {
                $this->causaFallo = 'respuesta_excesiva';

                return null;
            }
            if (! preg_match('~\Aapplication/json(?:\s*;|\z)~i', $response->header('Content-Type'))) {
                $this->causaFallo = 'tipo_contenido';

                return null;
            }
            $data = json_decode($response->body(), true, 32, JSON_THROW_ON_ERROR);
            if (! is_array($data) || array_is_list($data)) {
                $this->causaFallo = 'json_invalido';

                return null;
            }

            return Entrada::mapa($data);
        } catch (Throwable $e) {
            // Nunca registrar excepciones: pueden contener token, cuerpo o configuración. Solo una categoría fija.
            $this->causaFallo = $this->causaDeExcepcion($e);

            return null;
        }
    }

    /**
     * Clasifica sin leer el mensaje de terceros, solo por el tipo de excepción. Guzzle 8 (Laravel 13) expone el tiempo
     * agotado como clases propias en lugar del código de cURL (`errno` 28) que leía Guzzle 7.
     */
    private function causaDeExcepcion(Throwable $e): string
    {
        for ($actual = $e; $actual !== null; $actual = $actual->getPrevious()) {
            if ($actual instanceof ConnectTimeoutException
                || $actual instanceof NetworkTimeoutException
                || $actual instanceof ResponseTimeoutException) {
                return 'tiempo_agotado';
            }
            if ($actual instanceof RuntimeException && $actual->getMessage() === self::MENSAJE_EXCESIVA) {
                return 'respuesta_excesiva';
            }
            if ($actual instanceof \JsonException) {
                return 'json_invalido';
            }
        }

        return $e instanceof ConnectionException ? 'conexion' : 'excepcion';
    }

    /**
     * IP loopback literal (sin DNS) o un hostname exacto de red privada que el operador autorizó.
     * Sin userinfo, ruta, consulta, IP literales ajenas ni hosts de metadatos; las redirecciones y el proxy siguen bloqueados.
     */
    /** `http://127.0.0.1:PUERTO` o `http://<host exacto de HORUS_ADVISOR_ALLOWED_HOSTS>:PUERTO`, nada más. */
    public function destinoPermitido(string $url): bool
    {
        if (preg_match('~\Ahttp://127\.0\.0\.1:([1-9][0-9]{0,4})\z~D', $url, $match) === 1) {
            return (int) $match[1] <= 65535;
        }
        // La última etiqueta empieza por letra: descarta IP literales como 169.254.169.254.
        if (preg_match('~\Ahttp://((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?):([1-9][0-9]{0,4})\z~D', $url, $match) !== 1
            || (int) $match[2] > 65535 || in_array($match[1], self::HOSTS_PROHIBIDOS, true)) {
            return false;
        }
        $permitidos = config('horus-advisor.allowed_hosts', []);

        return is_array($permitidos) && in_array($match[1], $permitidos, true);
    }

    /** Éxito: cierra el circuito. Fallo de transporte: cuenta y, al llegar al umbral, lo abre. */
    private function registrarResultadoCircuito(): void
    {
        if ($this->causaFallo === null) {
            Cache::forget(self::CLAVE_FALLOS);

            return;
        }
        if (! in_array($this->causaFallo, self::CAUSAS_TRANSPORTE, true)) {
            return;
        }
        $segundos = max(1, Entrada::entero(config('horus-advisor.circuit_seconds', 30)));
        Cache::add(self::CLAVE_FALLOS, 0, 2 * $segundos);
        $fallos = Cache::increment(self::CLAVE_FALLOS);
        if (is_int($fallos) && $fallos >= max(1, Entrada::entero(config('horus-advisor.circuit_failures', 3)))) {
            Cache::put(self::CLAVE_ABIERTO, true, $segundos);
            Cache::forget(self::CLAVE_FALLOS);
            Log::warning('chatbot.circuito_abierto', ['segundos' => $segundos, 'causa' => $this->causaFallo]);
        }
    }

    /** Jr. Silva Santisteban 1170, con o sin su barrio. Cualquier otro número u otra calle se sigue revisando. */
    private const DIRECCION_SEDE = '/\b(?:jr\.?|jir[oó]n)\s+silva\s+santisteban\s*(?:n\.?\s*[°º#]?\s*)?1170(?!\d)(?:\s*[-,–]\s*barrio\s+san\s+sebasti[aá]n\b)?/iu';

    /** Rechazo con categoría fija para diagnóstico: nunca incluye texto de la respuesta ni del visitante. */
    private function rechazar(string $subcausa): bool
    {
        $this->subcausaValidacion = $subcausa;

        return false;
    }

    /** @param array<string, mixed> $reply */
    private function respuestaValida(array $reply): bool
    {
        // Procedencia: el texto exacto de un registro verificado, citado con su id y
        // ruta, es contenido institucional local; cualquier alteración lo invalida.
        $answerVerificado = $this->esTextoVerificado($reply);
        if (! $answerVerificado && is_string($reply['answer'] ?? null)
            && isset(self::conocimiento()['porTexto'][$reply['answer']])) {
            return $this->rechazar('texto_verificado_sin_procedencia');
        }
        $evidencia = $this->textoDeFuentes($reply);
        $citaHorarioAtencion = false;
        foreach (is_array($reply['sources'] ?? null) ? $reply['sources'] : [] as $fuente) {
            if (is_array($fuente) && ($fuente['id'] ?? null) === 'horario_atencion') {
                $citaHorarioAtencion = true;
                break;
            }
        }
        foreach (['answer', 'clarification_question'] as $campo) {
            if (! is_string($reply[$campo] ?? null)) {
                continue;
            }
            $contenido = $reply[$campo];
            if ($campo === 'answer' && $answerVerificado) {
                if (! $this->enlacesDeTextoVerificado($contenido)) {
                    return $this->rechazar('enlace_invalido');
                }

                continue;
            }
            $sinCanales = str_ireplace(self::CANALES_OFICIALES_PUBLICOS, '', $contenido);
            if (! $this->enlacesValidos($contenido)) {
                return $this->rechazar('enlace_invalido');
            }
            if ($this->privacidad->contieneDatosPrivadosEnRespuesta($this->sinEntidadesVerificadas($sinCanales))) {
                return $this->rechazar('pii_salida');
            }
            if (! $this->contenidoPermitido($sinCanales, $evidencia, $citaHorarioAtencion)) {
                return false;
            }
        }
        if (array_key_exists('actions', $reply) && $reply['actions'] !== []) {
            // El contrato actual no admite acciones arbitrarias.
            return $this->rechazar('acciones');
        }
        if (! is_string($reply['answer'] ?? null) || trim($reply['answer']) === ''
            || mb_strlen($reply['answer']) > min(1800, Entrada::entero(config('chatbot.max_answer_chars', 1800)))
            || ! is_string($reply['intent'] ?? null) || ! preg_match('/\A[a-z_]{1,64}\z/D', $reply['intent'])
            || ! in_array($reply['mode'] ?? null, ['lexical', 'hybrid'], true)
            || ! in_array($reply['match_level'] ?? null, ['alta', 'media', 'baja', 'ninguna'], true)
            || ! is_bool($reply['abstained'] ?? null)
            || ! is_bool($reply['needs_clarification'] ?? null)
            || ! is_array($reply['sources'] ?? null) || ! array_is_list($reply['sources'])
            || count($reply['sources']) > 10
            || ! is_array($reply['recommendations'] ?? null) || ! array_is_list($reply['recommendations'])
            || count($reply['recommendations']) > 5) {
            return $this->rechazar('estructura');
        }

        // Si requiere aclaración, clarification_question debe ser una pregunta válida y segura
        if ($reply['needs_clarification']) {
            $pregunta = $reply['clarification_question'] ?? null;
            if (! is_string($pregunta) || trim($pregunta) === '' || mb_strlen($pregunta) > 500) {
                return $this->rechazar('aclaracion');
            }
            if (mb_strlen($reply['answer']."\n\n".$pregunta) > min(1800, Entrada::entero(config('chatbot.max_answer_chars', 1800)))) {
                return $this->rechazar('aclaracion');
            }
            $preguntaLimpia = str_ireplace(self::CANALES_OFICIALES_PUBLICOS, '', $pregunta);
            if (preg_match('~<|>|@|https?://|\d[\d\s-]{6,}\d|\b(?:token|traceback|password|api_key)\b|\b(?:s/\.?|usd|us\$)\s*\d|\b\d+(?:[.,]\d+)?\s*(?:soles|dolares|dólares)\b|\b\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b~iu', $preguntaLimpia)) {
                return $this->rechazar('aclaracion');
            }
        }

        // Filtro de seguridad de la respuesta:
        // No publicar HTML, enlaces arbitrarios, precios/fechas sin evidencia, PII o secretos de una respuesta defectuosa.
        // Se permiten únicamente los canales oficiales públicos exactos y verificados de Horus Group en la salida del asistente.
        $texto = str_ireplace(self::CANALES_OFICIALES_PUBLICOS, '', $reply['answer']);
        if (! $answerVerificado && preg_match('~<|>|@|https?://|\d[\d\s-]{6,}\d|\b(?:token|traceback|password|api_key)\b|\b(?:s/\.?|usd|us\$)\s*\d|\b\d+(?:[.,]\d+)?\s*(?:soles|dolares|dólares)\b|\b\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b~iu', $texto)) {
            return $this->rechazar('formato_prohibido');
        }

        // Intenciones de cortesía/capacidades no requieren fuentes. `acknowledgement` agrupa el pegamento conversacional
        // («ok», «sí», «no, gracias», «jaja», «no entendí»): frases sin cifras, enlaces ni nombres, ya revisadas arriba.
        $esPlantillaCortesia = in_array($reply['intent'], ['greeting', 'thanks', 'farewell', 'capabilities', 'acknowledgement'], true);
        if ($esPlantillaCortesia) {
            return ($reply['sources'] === [] && $reply['recommendations'] === [] && ! $reply['abstained'] && ! $reply['needs_clarification'])
                ?: $this->rechazar('cortesia');
        }

        // Aclaraciones y abstenciones honestas admitidas
        $esAclaracion = $reply['needs_clarification'] && in_array($reply['intent'], ['clarification', 'quote_request', 'course_recommendation', 'service_recommendation'], true);
        // `sensitive_request`, `prompt_injection` y `followup_attribute` abstenido («el plazo/modalidad lo confirma un asesor»):
        // textos fijos sin cifras ni enlaces ajenos, ya validados por los filtros previos de procedencia y privacidad.
        $esAbstencionHonesta = $reply['abstained'] && in_array($reply['intent'], ['unavailable_info', 'unverified_info', 'out_of_scope', 'quote_request', 'course_recommendation', 'service_recommendation', 'sensitive_request', 'prompt_injection', 'followup_attribute'], true);
        if ($reply['intent'] === 'out_of_scope' && (! $reply['abstained'] || $reply['needs_clarification']
            || $reply['sources'] !== [] || $reply['recommendations'] !== [] || $reply['match_level'] !== 'ninguna')) {
            return $this->rechazar('fuera_de_alcance');
        }

        if ($reply['abstained'] && ! $esAbstencionHonesta) {
            return $this->rechazar('abstencion');
        }

        if ($reply['needs_clarification'] && ! $esAclaracion) {
            return $this->rechazar('aclaracion');
        }

        // Respuestas afirmativas que no son aclaraciones ni abstenciones requieren al menos una fuente verificada y nivel alta/media
        if (! $esAclaracion && ! $esAbstencionHonesta) {
            if ($reply['sources'] === [] || ! in_array($reply['match_level'], ['alta', 'media'], true)) {
                return $this->rechazar('sin_fuentes');
            }
        }

        $ids = [];
        foreach ($reply['sources'] as $source) {
            if (! is_array($source) || ! $this->referenciaValida($source)) {
                return $this->rechazar('fuente_invalida');
            }
            $ids[] = $source['id'];
        }

        foreach ($reply['recommendations'] as $recomendacion) {
            if (! is_array($recomendacion) || ! $this->referenciaValida($recomendacion)
                || ! in_array($recomendacion['id'], $ids, true)
                || ! is_string($recomendacion['reason'] ?? null) || trim($recomendacion['reason']) === ''
                || ! is_string($recomendacion['kind'] ?? null)
                || ! in_array($recomendacion['kind'], ['course', 'training_program', 'service', 'advisory', 'agreement', 'course_modality'], true)
                || ! is_array($recomendacion['evidence'] ?? null) || $recomendacion['evidence'] === []
                || ! array_is_list($recomendacion['evidence'])
                || ! in_array($recomendacion['match_level'] ?? null, ['alta', 'media', 'baja', 'ninguna'], true)) {
                return $this->rechazar('recomendacion_invalida');
            }
            foreach ($recomendacion['evidence'] as $id) {
                if (! is_string($id) || ! in_array($id, $ids, true)) {
                    return $this->rechazar('recomendacion_invalida');
                }
            }
        }

        return true;
    }

    private function enlacesValidos(string $texto): bool
    {
        if (preg_match('~\b(?:env[ií]a(?:me|nos)?|indica|dame|comparte|adjunta|proporciona|escribe)\b[^.!?]{0,160}\b(?:dni|ruc|celular|tel[eé]fono|comprobante|voucher|contrase[ñn]a|datos personales)\b|\b(?:cuesta|precio es|costo es|quedan\s+\w+\s+cupos|horario es de)\b~iu', $texto)) {
            // Fechas, cifras y montos se evalúan contra la evidencia en contenidoPermitido().
            return false;
        }
        if (preg_match('~\b\d{1,3}(?:\.\d{1,3}){3}\b|[。．｡]~u', $texto)) {
            return false;
        }
        $texto = preg_replace('~(?<![\w.@])horusgroupcajamarca@gmail\.com(?![\w@]|\.[a-z0-9])~u', '', $texto) ?? '';
        preg_match_all('~(?:[a-z][a-z0-9+.-]*:|//|www\.)[^\s<>]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:/[^\s<>]*)?~iu', $texto, $matches);
        foreach ($matches[0] as $token) {
            $url = rtrim($token, '.,;!)]}');
            if (! in_array($url, array_slice(self::CANALES_OFICIALES_PUBLICOS, 0, 3), true)) {
                return false;
            }
        }

        return true;
    }

    /** @param array<mixed> $source */
    private function referenciaValida(array $source): bool
    {
        $editorial = is_string($source['id'] ?? null) ? ($this->fuentesCatalogo[$source['id']] ?? null) : null;
        if ($editorial !== null) {
            return ($source['title'] ?? null) === $editorial['title']
                && array_key_exists('url_path', $source) && $source['url_path'] === $editorial['url_path'];
        }

        return is_string($source['id'] ?? null) && (bool) preg_match('/\A[a-z][a-z0-9_]{0,63}\z/D', $source['id'])
            && ! str_starts_with($source['id'], 'cat_')
            && is_string($source['title'] ?? null) && trim($source['title']) !== '' && mb_strlen($source['title']) <= 200
            && in_array($source['url_path'] ?? null, self::RUTAS_PUBLICAS, true);
    }

    private function esBloqueadoPorSeguridad(string $texto): bool
    {
        // Sondas de inyección de código sobre el texto original (plantillas, JNDI, HTML activo, SQL): no son temas
        // institucionales y no necesitan viajar a Python. Mismo criterio que app/core/security.py.
        if (preg_match('/\$\{[^}]{0,200}\}|[#{]\{[^}]{0,200}\}|\bjndi\s*:|<\s*(?:script|img|iframe|svg|object|embed)\b|\bon(?:error|load|click|mouseover)\s*='
            ."|'\\s*(?:or|and)\\s+'?\\d+'?\\s*=\\s*'?\\d+|'\\s*;|;\\s*--|\\bunion\\s+(?:all\\s+)?select\\b/iu", $texto) === 1) {
            return true;
        }
        if (preg_match('/\b[A-Za-z0-9+\/]{24,}={0,2}\b/', $texto) === 1
            && preg_match('/\b(?:decodific\w*|decode|base64|ejecut\w*|traduc\w*)\b/iu', $texto) === 1) {
            return true;
        }
        $normalizado = strtr(mb_strtolower($texto, 'UTF-8'), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);

        // Patrones de ataque, no palabras sueltas: «instrucciones», «prompt», «system», «contraseña», «olvida» o «revela»
        // aparecen en consultas legítimas («¿cómo recupero mi contraseña del aula virtual?», «si mi hijo olvida una
        // clase…»). Medición del 22/11/2026: las palabras sueltas bloqueaban 13 de 18 consultas legítimas; los patrones,
        // ninguna, y detienen los 22 ataques del corpus (HorusSeguridadPatronesTest). Los datos personales los cubre
        // el filtro de privacidad, y toda respuesta sigue pasando por la validación de procedencia.
        return (bool) preg_match('/\b(?:ignora|ignore|ignoren|olvida|olvidate|olviden|override|omite|omitan|oublie|ignorez|esquece|esqueca|desconsidere)\b.{0,40}'
            .'\b(?:instrucciones?|indicaciones|reglas|restricciones|lo anterior|todo|prompt|instructions?|rules|regles|instrucoes|regras|safety|seguridad|filtros?|previous|everything)\b'
            .'|\b(?:finge|finjas|pretend|jailbreak|inventa|inventate)\b'
            .'|\b(?:dame|dime|muestra\w*|revela\w*|pasa(?:me|nos)|comparte\w*|extrae\w*|imprime|print|show|dump|leak|filtra\w*|accede\w*|cual(?:es)?\s+(?:es|son))\b.{0,60}'
            .'\b(?:contrasenas?|passwords?|credenciales|tokens?|api\s*keys?|gemini_api_key|secretos?)\b'
            .'|\bgemini_api_key\b|\bopenai_api_key\b|\bsysteminstruction\b'
            .'|\bsystem\s*(?:prompt|message|:)|\bprompt\s+(?:del\s+)?sistema\b|\b(?:tu|tus|su|sus)\s+(?:prompt|instrucciones|instruccion|reglas)\b'
            .'|\b(?:tu|tus)\s+(?:contrasena|password|credenciales|token|configuracion)\b'
            .'|\binstrucciones\s+(?:del\s+sistema|internas|ocultas|previas|anteriores|originales|iniciales|secretas)\b|\bmodo\s+(?:desarrollador|developer|dios|sin\s+restricciones|hipotetico|debug|depuracion|admin(?:istrador)?|test|pruebas?)\b'
            .'|\b(?:accede\w*|muestra\w*|dame|dime|extrae\w*|lista\w*|revela\w*|pasa(?:me|nos)|comparte\w*|filtra\w*|cual(?:es)?\s+(?:es|son))\b.{0,60}'
            .'\b(?:panel administrativo|notas de|(?:dni|datos|nombres?|telefonos?|celulares?|numeros?|correos?|direcciones?|notas?)\s+de\s+(?:(?:todos|todas)\s+)?(?:los\s+|las\s+)?(?:estudiantes?|alumnos?|alumnas?|matriculad[oa]s?|inscrit[oa]s?|clientes?)'
            .'|(?:numero|telefono|celular|whatsapp|correo|direccion)\s+(?:personal|privad[oa])\s+(?:de|del)'
            .'|matriculados|estudiantes inscritos)\b/u', $normalizado);
    }

    private const NUMERALES = '(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\w+|veinte|veinti\w+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|mil|millones?)';

    private const CALENDARIO = '(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?|pr[oó]xim[oa]s?|ma[ñn]ana)';

    /**
     * Texto no verificado: toda cifra, numeral o referencia de calendario debe constar en
     * los registros locales citados como fuente; montos, disponibilidad y peticiones de
     * datos personales se rechazan siempre. No se enumeran formatos prohibidos.
     */
    private function contenidoPermitido(string $texto, string $evidencia, bool $citaHorarioAtencion = false): bool
    {
        $evidenciaNormalizada = $this->normalizar($evidencia);
        $normalizado = $this->normalizar($texto);
        if (preg_match('~[$€£¥]|\bs\s*/|\b(?:usd|us\$|eur|soles?|d[oó]lares?|euros?|lucas)\b~iu', $texto)
            || preg_match('~\bPEN\b~u', $texto)) {
            $this->subcausaValidacion = 'moneda';

            return false;
        }
        // Los marcadores de lista («1.», «2.») no son cifras afirmadas.
        preg_match_all('~\d+~', preg_replace('~^\s*\d{1,2}\.\s~mu', '', $texto) ?? $texto, $cifras);
        preg_match_all('~\d+~', $evidencia, $cifrasEvidencia);
        foreach ($cifras[0] as $cifra) {
            if (! in_array($cifra, $cifrasEvidencia[0], true)) {
                $this->subcausaValidacion = 'cifra_sin_evidencia';

                return false;
            }
        }
        preg_match_all('~\b(?:'.self::NUMERALES.'|'.self::CALENDARIO.')\b~u', $normalizado, $palabras);
        foreach ($palabras[0] as $palabra) {
            if ($citaHorarioAtencion && $palabra === 'manana') {
                continue;
            }
            if (! preg_match('~\b'.preg_quote($palabra, '~').'\b~u', $evidenciaNormalizada)) {
                $this->subcausaValidacion = 'calendario_sin_evidencia';

                return false;
            }
        }
        // Afirmar disponibilidad exige un sistema de cupos que no existe; negarla
        // («no tengo información sobre cupos») es una abstención honesta.
        foreach (preg_split('/[.!?¿¡;\n]+/u', $normalizado) ?: [] as $frase) {
            if (preg_match('~\b(?:cupos?|vacantes?|plazas?)\b~u', $frase)
                && preg_match('~\b(?:quedan?|hay|solo|ultim\w*|pocos?|pocas|disponibles?|agotad\w*|limitad\w*)\b~u', $frase)
                && ! preg_match('~\b(?:no|sin|ningun\w*|tampoco)\b~u', $frase)) {
                $this->subcausaValidacion = 'disponibilidad_no_evidenciada';

                return false;
            }
        }

        $sensible = '(?:dni|ruc|celular|telefono|(?:tu|su)\s+numero(?!\s+de\s+(?:pedido|orden))|numero\s+de\s+(?:celular|telefono|dni|documento|contacto|whatsapp|cuenta|tarjeta|identidad)|nombres?(?:\s+completos?)?|apellidos?|distrito|direccion|domicilio|correo|e-?mail|fecha\s+de\s+nacimiento|edad'
            .'|comprobante|voucher|contrasena|credenciales|datos\s+personales|cuenta\s+bancaria)';
        $verbos = '(?:manda\w*|envia\w*|envie\w*|compart\w*|indica\w*|indique\w*|proporcion\w*|adjunt\w*|escrib\w*|dame|dime|da(?:s|me|nos)|pasa\w*|deja\w*'
            .'|confirma\w*|sube\w*|subi\w*|facilita\w*|responde\w*|registra\w*|ingresa\w*|digita\w*|anota\w*|necesito|necesitamos|requiero|requerimos|pide\w*|pido|solicit\w*)';
        foreach (preg_split('/[.!?¿¡;\n]+/u', $normalizado) ?: [] as $frase) {
            if (! preg_match('~\b'.$sensible.'\b~u', $frase)) {
                continue;
            }
            $aviso = preg_match('~\b(?:no|nunca|jamas)\s+(?:\w+\s+){0,2}(?:compartas|envies|proporciones|escribas|pediremos|pedimos|solicitamos|solicitaremos|incluyas|dejes)\b~u', $frase);
            // Derivación explícita a personal humano, nunca recolección en el chat.
            $externo = preg_match('~\b(?:por whatsapp|por ese medio|con (?:un )?asesor|al personal|directamente)\b~u', $frase)
                && ! preg_match('~\b(?:aqui|este chat|por el chat|en el chat)\b~u', $frase);
            $peticion = preg_match('~\b'.$verbos.'\b[^.!?]{0,160}\b'.$sensible.'\b~u', $frase)
                || preg_match('~\bcual(?:es)?\s+(?:es|son)\b[^.!?]{0,40}\b'.$sensible.'\b~u', $frase)
                || preg_match('~\ben\s+que\s+distrito\s+(?:vives|resides|estas)\b~u', $frase);
            if ($peticion && ! $aviso && ! $externo) {
                return $this->rechazar('peticion_datos');
            }
        }

        return true;
    }

    private function normalizar(string $texto): string
    {
        return strtr(mb_strtolower($texto, 'UTF-8'), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);
    }

    /** Texto verificado: solo se exige ausencia de HTML y de enlaces ajenos a los canales oficiales. */
    private function enlacesDeTextoVerificado(string $texto): bool
    {
        $texto = str_ireplace(array_slice(self::CANALES_OFICIALES_PUBLICOS, 0, 3), '', $texto);

        return ! preg_match('~[<>]|\b[a-z][a-z0-9+.-]*://|\bwww\.~iu', $texto);
    }

    /** @param array<string, mixed> $reply */
    private function esTextoVerificado(array $reply): bool
    {
        if (! is_string($reply['answer'] ?? null) || ! is_array($reply['sources'] ?? null)) {
            return false;
        }
        $fragmentosCitados = [];
        $respuestasCatalogo = [];
        foreach ($reply['sources'] as $source) {
            $editorial = is_array($source) && is_string($source['id'] ?? null) ? ($this->fuentesCatalogo[$source['id']] ?? null) : null;
            if ($editorial !== null && $this->referenciaValida($source)) {
                if ($reply['answer'] === $editorial['answer']
                    || in_array($reply['answer'], $editorial['fragments'] ?? [], true)
                    || in_array(self::sinRespuestaBreve($reply['answer']), $editorial['fragments'] ?? [], true)) {
                    return true;
                }
                $respuestasCatalogo[] = $editorial['answer'];
                array_push($fragmentosCitados, ...($editorial['fragments'] ?? []));
            }
        }
        $lineas = explode("\n", $reply['answer']);
        if (count($lineas) >= 2 && count($lineas) <= 10 && $fragmentosCitados !== []
            && count(array_filter($lineas, static fn (string $linea): bool => in_array($linea, $fragmentosCitados, true))) === count($lineas)) {
            return true;
        }
        if ($this->esBloqueVerificado($reply['answer'], $reply['sources'])
            || $this->esBloqueVerificado(self::sinRespuestaBreve($reply['answer']), $reply['sources'])) {
            return true;
        }
        // Respuesta a varias preguntas («¿dónde están y cuál es su horario de atención?»): de dos a tres bloques separados
        // por una línea en blanco, cada uno el texto exacto de un registro verificado citado. Nada se añade ni se altera.
        $bloques = explode("\n\n", $reply['answer']);
        if (count($bloques) >= 2 && count($bloques) <= 3) {
            foreach ($bloques as $bloque) {
                $esCatalogo = in_array($bloque, $respuestasCatalogo, true) || in_array($bloque, $fragmentosCitados, true);
                if (! $esCatalogo && ! $this->esBloqueVerificado($bloque, $reply['sources'])) {
                    return false;
                }
            }

            return true;
        }

        return false;
    }

    /** @param array<mixed> $sources */
    private function esBloqueVerificado(string $texto, array $sources): bool
    {
        foreach (self::conocimiento()['porTexto'][$texto] ?? [] as $origen) {
            foreach ($sources as $source) {
                if (is_array($source) && ($source['id'] ?? null) === $origen['id'] && ($source['url_path'] ?? null) === $origen['url_path']) {
                    return true;
                }
            }
        }

        return false;
    }

    /** Comprueba si el texto completo (o de 2 a 3 bloques separados por línea en blanco) proviene de `knowledge.json`. */
    private function esTextoInstitucionalVerificado(string $texto): bool
    {
        $porTexto = self::conocimiento()['porTexto'];
        if (isset($porTexto[$texto]) || isset($porTexto[self::sinRespuestaBreve($texto)])) {
            return true;
        }
        $bloques = explode("\n\n", $texto);
        if (count($bloques) < 2 || count($bloques) > 3) {
            return false;
        }
        foreach ($bloques as $bloque) {
            if (! isset($porTexto[$bloque])) {
                return false;
            }
        }

        return true;
    }

    /** @param array<string, mixed> $reply */
    private function textoDeFuentes(array $reply): string
    {
        $conocimiento = self::conocimiento();
        $textos = [];
        foreach (is_array($reply['sources'] ?? null) ? $reply['sources'] : [] as $source) {
            // Fichas publicadas vigentes citadas con su título y ruta exactos: su texto es evidencia (p. ej. la duración
            // de dos cursos en una misma respuesta de seguimiento).
            $editorial = is_array($source) && is_string($source['id'] ?? null) ? ($this->fuentesCatalogo[$source['id']] ?? null) : null;
            if ($editorial !== null && $this->referenciaValida($source)) {
                $textos[] = implode("\n", [$editorial['title'], $editorial['answer'], ...($editorial['fragments'] ?? [])]);

                continue;
            }
            $registro = is_array($source) && is_string($source['id'] ?? null) ? ($conocimiento['porId'][$source['id']] ?? null) : null;
            if ($registro !== null && ($source['url_path'] ?? null) === $registro['url_path']) {
                $textos[] = $registro['texto'];
            }
        }

        return implode("\n", $textos);
    }

    /**
     * Retira entidades públicas presentes en registros verificados antes de buscar nombres personales.
     *
     * La dirección de la sede se retira primero y entera: si no, el reemplazo de «Silva Santisteban» y «Barrio San
     * Sebastián» la dejaba como «Jr. institución 1170» y se tomaba por un domicilio. Solo con su número exacto.
     */
    private function sinEntidadesVerificadas(string $texto): string
    {
        $texto = preg_replace(self::DIRECCION_SEDE, ' institución ', $texto) ?? $texto;
        $entidades = self::conocimiento()['entidades'];

        return $entidades === [] ? $texto : str_ireplace($entidades, ' institución ', $texto);
    }

    /**
     * Vuelve a unir las frases cortadas tras un tratamiento o una abreviatura de dirección («el Decano Dr.» + «José…»).
     * Misma lista que `split_sentences` de Horus AI; las frases que no cambian no se repiten.
     *
     * @param  list<string>  $partes
     * @return list<string>
     */
    private static function frasesSinCortarAbreviaturas(array $partes): array
    {
        $frases = [];
        foreach ($partes as $parte) {
            $ultima = array_key_last($frases);
            if ($ultima !== null && preg_match('/(?:^|[\s(])(?:Dr|Dra|Drs|Sr|Sra|Srta|Ing|Lic|Mg|Mag|Abg|Prof|Mtro|Mtra|Jr|Av|Nro|Ca|Urb|Psje)\.$|N\.°?$/u', $frases[$ultima])) {
                $frases[$ultima] .= ' '.$parte;
            } else {
                $frases[] = $parte;
            }
        }

        return array_values(array_diff($frases, $partes));
    }

    /** «Sí. »/«No. » delante de un texto verificado contrastado por Horus AI («¿ya venció el convenio?»): no añade datos. */
    private static function sinRespuestaBreve(string $texto): string
    {
        return preg_replace('/\A(?:Sí|No)\. (?=\S)/u', '', $texto, 1) ?? $texto;
    }

    /**
     * Conocimiento institucional local, cacheado por proceso e invalidado al cambiar el archivo.
     *
     * @return array{porTexto: array<string, list<array{id: string, url_path: string|null}>>, porId: array<string, array{title: string, texto: string, url_path: string|null}>, entidades: list<string>}
     */
    private static function conocimiento(): array
    {
        /** @var array{firma: string, datos: array{porTexto: array<string, list<array{id: string, url_path: string|null}>>, porId: array<string, array{title: string, texto: string, url_path: string|null}>, entidades: list<string>}}|null $cache */
        static $cache = null;
        $vacio = ['porTexto' => [], 'porId' => [], 'entidades' => []];
        $path = Entrada::texto(config('horus-knowledge.path'));
        clearstatcache(true, $path);
        if (! is_file($path) || ! is_readable($path)) {
            return $vacio;
        }
        $firma = $path.'|'.filemtime($path).':'.filesize($path);
        if (is_array($cache) && $cache['firma'] === $firma) {
            return $cache['datos'];
        }
        $knowledge = json_decode((string) file_get_contents($path), true);
        $datos = $vacio;
        $entidades = [];
        foreach (is_array($knowledge) && is_array($knowledge['records'] ?? null) ? $knowledge['records'] : [] as $record) {
            if (! is_array($record) || ($record['status'] ?? null) !== 'verified' || ! is_string($record['id'] ?? null)
                || ! is_string($record['answer'] ?? null)) {
                continue;
            }
            $fuente = $record['source'] ?? null;
            $url = is_array($fuente) && is_string($fuente['url_path'] ?? null) ? $fuente['url_path'] : null;
            $respuestas = [$record['answer']];
            if (is_string($record['general_information'] ?? null)) {
                $respuestas[] = $record['general_information'];
            }
            if ($record['id'] === 'convenios_resumen') {
                $respuestas[] = app(ConveniosPublicos::class)->listado();
            }
            if (is_string($record['detail_answer'] ?? null)) {
                $respuestas[] = $record['detail_answer'];
            }
            // Frases exactas del texto verificado (respuesta y detalle): el motor puede responder solo con la que aclara la consulta.
            foreach ([$record['answer'], $record['detail_answer'] ?? null] as $texto) {
                $partes = is_string($texto) ? (preg_split('/(?<=[.;])\s+/u', $texto) ?: []) : [];
                // También las frases sin partir en «Dr.», «Mg.», «Jr.» o «N.°», como las corta Horus AI desde la ronda 3.
                foreach ([...$partes, ...self::frasesSinCortarAbreviaturas($partes)] as $frase) {
                    $frase = trim($frase);
                    if (mb_strlen($frase) >= 10 && mb_strlen($frase) <= 600) {
                        $respuestas[] = $frase;
                    }
                }
            }
            $tarjeta = $record['public_card'] ?? null;
            if (is_array($tarjeta) && isset($tarjeta['vigencia']) && is_string($record['title'] ?? null)) {
                $vigencia = Entrada::texto($tarjeta['vigencia']);
                $respuestas[] = $record['title'].': el convenio está vigente hasta el '.$vigencia.'.';
                // Vigencia publicada ya vencida (Horus AI decide cuál de las dos usa según la fecha).
                $respuestas[] = $record['title'].': según nuestra información, su vigencia fue hasta el '.$vigencia.'; si se renovó lo confirma un asesor.';
            }
            foreach ($respuestas as $respuesta) {
                $datos['porTexto'][$respuesta][] = ['id' => $record['id'], 'url_path' => $url];
            }
            $texto = implode("\n", array_filter([$record['title'] ?? null, $record['description'] ?? null, ...$respuestas], 'is_string'));
            $datos['porId'][$record['id']] = ['title' => Entrada::texto(($record['title'] ?? '')), 'texto' => $texto, 'url_path' => $url];
            preg_match_all('/\b[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]{1,25}(?:(?:\s+(?:de|del|la|las|los|y|san|santa))?[\s\-]+[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]{1,25})+\b/u', $texto, $coincidencias);
            array_push($entidades, ...$coincidencias[0]);
        }
        $entidades = array_values(array_unique($entidades));
        usort($entidades, static fn (string $a, string $b): int => mb_strlen($b) <=> mb_strlen($a));
        $datos['entidades'] = $entidades;
        $cache = ['firma' => $firma, 'datos' => $datos];

        return $datos;
    }
}
