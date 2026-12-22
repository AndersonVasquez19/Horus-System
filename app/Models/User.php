<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property string $estado
 * @property bool $debe_cambiar_password
 * @property string|null $telefono
 * @property bool $notificar_correo
 * @property bool $notificar_whatsapp
 * @property Carbon|null $bloqueado_hasta
 * @property Carbon|null $last_login_at
 */
final class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, SoftDeletes;

    protected $fillable = [
        'name',
        'email',
        'password',
        'estado',
        'debe_cambiar_password',
        'telefono',
        'notificar_correo',
        'notificar_whatsapp',
        'whatsapp_consentimiento_at',
        'bloqueado_hasta',
        'last_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'debe_cambiar_password' => 'boolean',
            'notificar_correo' => 'boolean',
            'notificar_whatsapp' => 'boolean',
            'whatsapp_consentimiento_at' => 'datetime',
            'bloqueado_hasta' => 'datetime',
            'last_login_at' => 'datetime',
        ];
    }

    public function estaActivo(): bool
    {
        return $this->estado === 'activo' && ! $this->trashed();
    }

    public function estaBloqueado(): bool
    {
        return $this->bloqueado_hasta !== null && $this->bloqueado_hasta->isFuture();
    }
}
