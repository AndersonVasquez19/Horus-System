<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\Reclamacion;

/**
 * Texto de la Hoja de Reclamación (Anexo I) para la copia al consumidor. El resultado se guarda tal cual
 * en `reclamacion_envios.cuerpo`, que es la constancia de lo remitido. El encabezado procede de la
 * configuración; los datos del proveedor que faltan se rotulan «no configurado», nunca se inventan.
 */
final class HojaReclamacion
{
    public const TITULO = 'LIBRO DE RECLAMACIONES — HOJA DE RECLAMACIÓN';

    /** Rótulos que escribe {@see cuerpo()}: solo ellos abren un campo al leer el texto de vuelta. */
    private const ETIQUETAS = [
        'Razón social', 'RUC', 'Dirección del establecimiento', 'Código de identificación del libro', 'Número',
        'Fecha de registro', 'Nombres y apellidos', 'Documento', 'Domicilio', 'Teléfono', 'Correo electrónico',
        'Representante (menor de edad)', 'Domicilio del representante', 'Teléfono del representante',
        'Correo del representante', 'Tipo', 'Descripción', 'Monto', 'Detalle', 'Pedido', 'Respuesta solicitada por',
        'Fecha límite de respuesta',
    ];

    /** Texto libre del consumidor (puede tener varias líneas): solo lo cierra el rótulo que le sigue en la hoja. */
    private const SIGUIENTE = ['Detalle' => 'Pedido', 'Pedido' => 'Respuesta solicitada por'];

    public static function asunto(Reclamacion $r): string
    {
        $razon = self::proveedor('razon_social');

        return 'Hoja de Reclamación N° '.$r->numero.($razon !== null ? ' | '.$razon : '');
    }

    public static function cuerpo(Reclamacion $r): string
    {
        $linea = fn (string $etiqueta, ?string $valor): string => $etiqueta.': '.($valor !== null && $valor !== '' ? $valor : '—');
        $no = 'no configurado';
        $texto = [
            self::TITULO,
            $linea('Razón social', self::proveedor('razon_social') ?? $no),
            $linea('RUC', self::proveedor('ruc') ?? $no),
            $linea('Dirección del establecimiento', self::proveedor('direccion') ?? $no),
            $linea('Código de identificación del libro', self::proveedor('codigo_libro') ?? $no),
            $linea('Número', $r->numero),
            $linea('Fecha de registro', ($r->recibida_at?->setTimezone(Entrada::texto(config('reclamaciones.zona_horaria', 'America/Lima')))->format('d/m/Y H:i') ?? '')),
            '',
            '1. IDENTIFICACIÓN DEL CONSUMIDOR RECLAMANTE',
            $linea('Nombres y apellidos', $r->nombres.' '.$r->apellidos),
            $linea('Documento', strtoupper($r->tipo_documento).' '.$r->numero_documento),
            $linea('Domicilio', $r->domicilio),
            $linea('Teléfono', $r->telefono),
            $linea('Correo electrónico', $r->email),
        ];
        if ($r->es_menor) {
            $texto[] = $linea('Representante (menor de edad)', $r->representante_nombre);
            $texto[] = $linea('Domicilio del representante', $r->representante_domicilio);
            $texto[] = $linea('Teléfono del representante', $r->representante_telefono);
            $texto[] = $linea('Correo del representante', $r->representante_email);
        }
        $texto[] = '';
        $texto[] = '2. IDENTIFICACIÓN DEL BIEN CONTRATADO';
        $texto[] = $linea('Tipo', $r->bien_tipo);
        $texto[] = $linea('Descripción', $r->bien_descripcion);
        $texto[] = $linea('Monto', $r->monto_bien !== null ? 'S/ '.$r->monto_bien : null);
        $texto[] = '';
        $texto[] = '3. DETALLE DE LA RECLAMACIÓN Y PEDIDO DEL CONSUMIDOR';
        $texto[] = $linea('Tipo', $r->tipo === 'reclamo' ? 'Reclamo' : 'Queja');
        $texto[] = 'Detalle: '.$r->detalle;
        $texto[] = 'Pedido: '.$r->pedido;
        $texto[] = $linea('Respuesta solicitada por', $r->canal_respuesta === 'carta' ? 'carta' : 'correo electrónico');
        $texto[] = '';
        $texto[] = 'Fecha límite de respuesta: '.$r->fecha_limite->format('d/m/Y');
        $texto[] = 'Conserve esta copia como constancia de su reclamación.';

        return implode("\n", $texto);
    }

    /**
     * Lee de vuelta un texto escrito por {@see cuerpo()} (también la constancia ya guardada) para presentarlo en el
     * correo HTML. No consulta la reclamación: lo que se muestra es exactamente lo remitido. Las líneas previas al
     * título quedan como introducción y las que no son campos, como notas. Devuelve null si no es una hoja.
     *
     * @return array{intro: list<string>, secciones: list<array{titulo: string|null, campos: list<array{etiqueta: string, valor: string}>}>, notas: list<string>}|null
     */
    public static function leer(string $texto): ?array
    {
        $lineas = preg_split('/\r\n|\n|\r/', $texto);
        $inicio = $lineas === false ? false : array_search(self::TITULO, $lineas, true);
        if ($lineas === false || $inicio === false) {
            return null;
        }

        $intro = array_values(array_filter(array_map(trim(...), array_slice($lineas, 0, $inicio)), static fn (string $l): bool => $l !== ''));
        $secciones = [];
        $notas = [];
        $titulo = null;
        $campos = [];
        // Campo en curso: se guarda al llegar el siguiente rótulo o título, o al final.
        $etiqueta = null;
        $valor = '';
        foreach (array_slice($lineas, $inicio + 1) as $linea) {
            $abierto = $etiqueta !== null && array_key_exists($etiqueta, self::SIGUIENTE);
            if (preg_match('/^([^:]{1,60}): ?(.*)$/u', $linea, $m) === 1 && in_array($m[1], self::ETIQUETAS, true)
                && (! $abierto || self::SIGUIENTE[$etiqueta] === $m[1])) {
                if ($etiqueta !== null) {
                    $campos[] = ['etiqueta' => $etiqueta, 'valor' => trim($valor)];
                }
                [$etiqueta, $valor] = [$m[1], $m[2]];

                continue;
            }
            if ($abierto) {
                $valor .= "\n".$linea;

                continue;
            }
            if (preg_match('/^\d+\. [^:\p{Ll}]+$/u', $linea) === 1) {
                if ($etiqueta !== null) {
                    $campos[] = ['etiqueta' => $etiqueta, 'valor' => trim($valor)];
                }
                $secciones[] = ['titulo' => $titulo, 'campos' => $campos];
                [$titulo, $campos, $etiqueta, $valor] = [$linea, [], null, ''];
            } elseif (trim($linea) !== '') {
                $notas[] = trim($linea);
            }
        }
        if ($etiqueta !== null) {
            $campos[] = ['etiqueta' => $etiqueta, 'valor' => trim($valor)];
        }
        $secciones[] = ['titulo' => $titulo, 'campos' => $campos];

        return ['intro' => $intro, 'secciones' => $secciones, 'notas' => $notas];
    }

    private static function proveedor(string $clave): ?string
    {
        $valor = config('reclamaciones.proveedor.'.$clave);

        return is_string($valor) && trim($valor) !== '' ? trim($valor) : null;
    }
}
