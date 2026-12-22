<#
.SYNOPSIS
    Lanzador local unificado para Horus System (Laravel 13 + Inertia v2 + Vue 3).
.DESCRIPTION
    Inicia backend (127.0.0.1:8000), Vite HMR (127.0.0.1:5173) y opcionalmente el worker de cola.
    Todo vive bajo un único origen: http://127.0.0.1:8000
    Presiona Ctrl+C para detener todos los servicios limpiamente.
.EXAMPLE
    .\scripts\dev.ps1
    .\scripts\dev.ps1 -WithQueue
    .\scripts\dev.ps1 -Port 8080 -VitePort 5174 -OpenBrowser
#>
param(
    [int]$Port = 8000,
    [int]$VitePort = 5173,
    [switch]$WithQueue,
    [switch]$OpenBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error 'No se encontró Node.js en PATH.'
    exit 1
}

$nodeArgs = @('scripts/dev.mjs', "--port=$Port", "--vite-port=$VitePort")
if ($WithQueue) {
    $nodeArgs += '--with-queue'
}

if ($OpenBrowser) {
    Start-Job -ScriptBlock {
        param($url)
        Start-Sleep -Seconds 3
        Start-Process $url
    } -ArgumentList "http://127.0.0.1:$Port" | Out-Null
}

& node @nodeArgs
exit $LASTEXITCODE
