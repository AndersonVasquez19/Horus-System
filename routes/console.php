<?php

use Illuminate\Support\Facades\Schedule;

if (config('academico.ediciones_estados_auto.activo') === true) {
    Schedule::command('horus:ediciones-estados')
        ->dailyAt('00:15')
        ->timezone('America/Lima')
        ->withoutOverlapping(30);
}

if (config('academico.recordatorios_internos_enabled') === true) {
    Schedule::command('horus:recordatorios')
        ->dailyAt('08:00')
        ->timezone('America/Lima')
        ->withoutOverlapping(30);
}
