<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $transaccion_id
 * @property string $ruta
 * @property string $nombre_original
 * @property string $mime
 * @property int $tamano
 * @property string $hash_sha256
 * @property int|null $subido_por
 */
final class ComprobantePago extends Model
{
    protected $table = 'comprobantes_pago';

    protected $fillable = ['transaccion_id', 'ruta', 'nombre_original', 'mime', 'tamano', 'hash_sha256', 'subido_por'];

    /** @return BelongsTo<TransaccionPago, $this> */
    public function transaccion(): BelongsTo
    {
        return $this->belongsTo(TransaccionPago::class, 'transaccion_id');
    }
}
