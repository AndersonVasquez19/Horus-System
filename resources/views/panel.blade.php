<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title inertia>Panel Administrativo — {{ config('app.name', 'Horus Group') }}</title>
    <link rel="icon" type="image/png" href="/images/index/logos/logo-horus.png">
    @routes
    @vite(['resources/css/panel.css', 'resources/js/app.ts'])
    @inertiaHead
</head>
<body class="font-sans antialiased bg-[#f4f6f9] text-[#0f1b2d]">
    @inertia
</body>
</html>
