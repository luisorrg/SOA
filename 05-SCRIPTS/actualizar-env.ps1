# Aplica la configuración de esta entrega: copia .env.example sobre .env en los proyectos
# cuya configuración cambió (PM-01, PM-04, PM-05, IV-04/05/07 y frontend).
# Guarda el .env anterior como .env.respaldo. Ejecútalo una vez, antes de iniciar el sistema:
#   powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\actualizar-env.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Proyectos = @(
  "02-BACKEND/PM/PM-01",
  "02-BACKEND/PM/PM-04",
  "02-BACKEND/PM/PM-05",
  "02-BACKEND/IV/IV-04-05-07-IMPLEMENTACION-ACTUAL",
  "01-FRONTEND/CocinaEconomica-Frontend"
)
foreach ($rel in $Proyectos) {
  $dir = Join-Path $Root $rel
  $ejemplo = Join-Path $dir ".env.example"
  $env = Join-Path $dir ".env"
  if (!(Test-Path $ejemplo)) { Write-Warning "No existe $rel/.env.example"; continue }
  if (Test-Path $env) { Copy-Item $env (Join-Path $dir ".env.respaldo") -Force }
  Copy-Item $ejemplo $env -Force
  Write-Host "Actualizado: $rel/.env" -ForegroundColor Green
}
Write-Host "Listo. Si habías cambiado contraseñas o secretos en esos .env, cópialos desde .env.respaldo." -ForegroundColor Yellow
