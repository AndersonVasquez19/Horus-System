<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $codigo
 * @property string $nombre
 * @property bool $requiere_referencia
 * @property bool $requiere_comprobante
 * @property bool $activo
 * @property int $orden
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
final class MetodoPago extends Model
{
    protected $table = 'metodos_pago';

    protected $fillable = ['codigo', 'nombre', 'requiere_referencia', 'requiere_comprobante', 'activo', 'orden'];

    protected function casts(): array
    {
        return [
            'requiere_referencia' => 'boolean',
            'requiere_comprobante' => 'boolean',
            'activo' => 'boolean',
            'orden' => 'integer',
        ];
    }
}
