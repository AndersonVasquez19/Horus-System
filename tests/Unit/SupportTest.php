<?php

declare(strict_types=1);

use App\Domain\Reclamaciones\ReclamacionService;
use App\Support\QrGenerator;
use App\Support\SafeSpreadsheet;
use App\Support\WhatsAppService;
use Carbon\CarbonImmutable;

it('neutraliza fórmulas peligrosas en celdas de Excel', function (mixed $entrada, string $esperado): void {
    expect(SafeSpreadsheet::sanitize($entrada))->toBe($esperado);
})->with([
    ['=SUM(A1:A2)', "'=SUM(A1:A2)"],
    ['+1+1', "'+1+1"],
    ['-100', "'-100"],
    ['@cmd', "'@cmd"],
    ["\ttab", "'\ttab"],
    ["\rcr", "'\rcr"],
    ['Texto normal', 'Texto normal'],
    [null, ''],
]);

it('construye enlaces wa.me válidos normalizando números peruanos', function (): void {
    expect(WhatsAppService::enlaceManual('972 021 374', 'Hola'))
        ->toBe('https://wa.me/51972021374?text=Hola');

    expect(WhatsAppService::enlaceManual('51987654321'))
        ->toBe('https://wa.me/51987654321');
});

it('genera un código QR SVG en formato data URI', function (): void {
    $uri = QrGenerator::svgDataUri('https://horusgroup.pe/verificar/CERT-2026-0001');

    expect($uri)->toStartWith('data:image/svg+xml;base64,');
});

it('suma días hábiles omitiendo sábados y domingos', function (): void {
    $viernes = CarbonImmutable::parse('2026-12-18', 'America/Lima');
    $resultado = (new ReclamacionService)->sumarDiasHabiles($viernes, 2);

    expect($resultado->toDateString())->toBe('2026-12-22');
});
