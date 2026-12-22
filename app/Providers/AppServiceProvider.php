<?php

declare(strict_types=1);

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        $userOrIp = static function (Request $r): string {
            $id = $r->user()?->getAuthIdentifier();

            return is_scalar($id) ? (string) $id : (string) ($r->ip() ?? 'anon');
        };
        $emailKey = static function (Request $r): string {
            $email = $r->input('email');

            return strtolower(is_string($email) ? $email : '');
        };

        RateLimiter::for('login', fn (Request $r) => Limit::perMinute(10)->by(($r->ip() ?? 'anon').'|'.$emailKey($r)));
        RateLimiter::for('register', fn (Request $r) => Limit::perMinute(5)->by($r->ip() ?? 'anon'));
        RateLimiter::for('password-recovery', fn (Request $r) => Limit::perMinute(5)->by(($r->ip() ?? 'anon').'|'.$emailKey($r)));
        RateLimiter::for('panel-write', fn (Request $r) => Limit::perMinute(60)->by($userOrIp($r)));
        RateLimiter::for('panel-export', fn (Request $r) => Limit::perMinute(15)->by($userOrIp($r)));
        RateLimiter::for('consulta-dni', fn (Request $r) => Limit::perMinute(20)->by($userOrIp($r)));
        RateLimiter::for('pagos-resolver', fn (Request $r) => Limit::perMinute(20)->by($userOrIp($r)));
        RateLimiter::for('contacto-publico', fn (Request $r) => Limit::perMinute(5)->by($r->ip() ?? 'anon'));
        RateLimiter::for('reclamaciones-publico', fn (Request $r) => Limit::perMinute(5)->by($r->ip() ?? 'anon'));
        RateLimiter::for('api-busqueda', fn (Request $r) => Limit::perMinute(60)->by($userOrIp($r)));
    }
}
