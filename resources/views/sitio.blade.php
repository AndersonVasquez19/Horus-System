<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title inertia>{{ config('app.name', 'Horus Group SRL') }}</title>
    <link rel="icon" type="image/png" href="/images/index/logos/logo-horus.png">
    @routes
    @vite(['resources/css/sitio.css', 'resources/js/app.ts'])
    @inertiaHead
</head>
<body class="font-sans antialiased bg-white text-[#0A2540]">
    @inertia
</body>
</html>
