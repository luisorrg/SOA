# Instala las dependencias de todos los proyectos (ejecutar desde PowerShell).
#   powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\instalar-dependencias.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Projects = @(
  "02-BACKEND/IV/IV-01",
  "02-BACKEND/IV/IV-02",
  "02-BACKEND/IV/IV-03",
  "02-BACKEND/IV/IV-06",
  "02-BACKEND/IV/IV-04-05-07-IMPLEMENTACION-ACTUAL",
  "02-BACKEND/PM/PM-01",
  "02-BACKEND/PM/PM-02",
  "02-BACKEND/PM/PM-03",
  "02-BACKEND/PM/PM-04",
  "02-BACKEND/PM/PM-05",
  "02-BACKEND/PM/PM-06",
  "02-BACKEND/PM/PM-07",
  "01-FRONTEND/CocinaEconomica-Frontend"
)
$Fallidos = @()
foreach ($rel in $Projects) {
  $dir = Join-Path $Root $rel
  if (!(Test-Path (Join-Path $dir "package.json"))) { Write-Warning "No existe package.json: $rel"; continue }
  if (!(Test-Path (Join-Path $dir ".env")) -and (Test-Path (Join-Path $dir ".env.example"))) {
    Copy-Item (Join-Path $dir ".env.example") (Join-Path $dir ".env")
    Write-Warning "Se creó .env desde .env.example en $rel. Revisa sus credenciales."
  }
  Write-Host "Instalando $rel" -ForegroundColor Cyan
  Push-Location $dir
  try {
    npm ci
    if ($LASTEXITCODE -ne 0) {
      # Si el package-lock.json no coincide con package.json, npm install lo regenera.
      Write-Warning "npm ci falló en $rel; se intenta con npm install."
      npm install
      if ($LASTEXITCODE -ne 0) { $Fallidos += $rel }
    }
  }
  finally { Pop-Location }
}
if ($Fallidos.Count -gt 0) {
  Write-Host "No se pudieron instalar: $($Fallidos -join ', ')" -ForegroundColor Red
  exit 1
}
Write-Host "Instalación terminada. Revisa los .env antes de iniciar." -ForegroundColor Green
