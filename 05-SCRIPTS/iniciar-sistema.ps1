# Abre una ventana de PowerShell por servicio (ejecutar desde PowerShell).
#   powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\iniciar-sistema.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
function Start-ServiceWindow($name, $relative, $command) {
  $dir = Join-Path $Root $relative
  if (!(Test-Path (Join-Path $dir "package.json"))) { Write-Warning "No se encuentra $name en $dir"; return }
  if (!(Test-Path (Join-Path $dir "node_modules"))) {
    Write-Warning "$name no tiene node_modules. Ejecuta primero 05-SCRIPTS\instalar-dependencias.ps1. No se inicia."
    return
  }
  if (!(Test-Path (Join-Path $dir ".env")) -and (Test-Path (Join-Path $dir ".env.example"))) {
    Write-Warning "Falta .env para $name. Copia .env.example a .env y configura credenciales. No se inicia."
    return
  }
  $escaped = $dir.Replace("'", "''")
  $title = "$name"
  $bootstrap = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$escaped'; Get-Content '.env' | ForEach-Object { if (`$_ -match '^\s*([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable(`$matches[1].Trim(), `$matches[2], 'Process') } }; $command"
  Start-Process powershell -ArgumentList @("-NoExit", "-Command", $bootstrap)
  Start-Sleep -Seconds 2
}
# Primero PM-07 (autenticación) y las APIs base; después sus consumidores.
Start-ServiceWindow "PM-07 Usuarios y seguridad (3008)" "02-BACKEND/PM/PM-07" "npm run start:dev"
Start-ServiceWindow "IV-01 Inventario (3000)" "02-BACKEND/IV/IV-01" "npm run start:dev"
Start-ServiceWindow "IV-02 Movimientos (3001)" "02-BACKEND/IV/IV-02" "npm run start:dev"
Start-ServiceWindow "IV-03 Compras (3002)" "02-BACKEND/IV/IV-03" "npm run start:dev"
Start-ServiceWindow "PM-01 Catalogo de platillos (3011)" "02-BACKEND/PM/PM-01" "npm run start:dev"
Start-ServiceWindow "PM-02 Menu del dia (3003)" "02-BACKEND/PM/PM-02" "npm run start:dev"
Start-ServiceWindow "PM-03 Pedidos (3004)" "02-BACKEND/PM/PM-03" "npm run start:dev"
Start-ServiceWindow "PM-04 Estados de pedidos (3005)" "02-BACKEND/PM/PM-04" "npm run start:dev"
Start-ServiceWindow "PM-05 Recetas (3006)" "02-BACKEND/PM/PM-05" "npm run start:dev"
Start-ServiceWindow "PM-06 Preparacion (3007)" "02-BACKEND/PM/PM-06" "npm run start:dev"
Start-ServiceWindow "IV-06 Reporte de ventas (3009)" "02-BACKEND/IV/IV-06" "npm run start:dev"
Start-ServiceWindow "IV-04/05/07 Ventas, facturacion y reporte de compras (3010)" "02-BACKEND/IV/IV-04-05-07-IMPLEMENTACION-ACTUAL" "npm run dev:api"
Start-ServiceWindow "Frontend (5173)" "01-FRONTEND/CocinaEconomica-Frontend" "npm run dev"
Write-Host "Ventanas lanzadas. Espera a que cada API muestre su puerto y abre http://localhost:5173" -ForegroundColor Green
Write-Host "Para comprobar los servicios: powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\verificar-servicios.ps1" -ForegroundColor Yellow
