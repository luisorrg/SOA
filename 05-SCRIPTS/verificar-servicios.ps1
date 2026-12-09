# Comprueba qué servicios responden (ejecutar con el sistema iniciado).
#   powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\verificar-servicios.ps1
$Servicios = @(
  @{ Nombre = "IV-01 Inventario";             Url = "http://localhost:3000/api/ingredientes" },
  @{ Nombre = "IV-02 Movimientos";            Url = "http://localhost:3001/api/movimientos?limite=1" },
  @{ Nombre = "IV-03 Compras";                Url = "http://localhost:3002/api/proveedores?limite=1" },
  @{ Nombre = "PM-01 Catalogo de platillos";  Url = "http://localhost:3011/api/health" },
  @{ Nombre = "PM-02 Menu del dia";           Url = "http://127.0.0.1:3003/api/menus" },
  @{ Nombre = "PM-03 Pedidos";                Url = "http://127.0.0.1:3004/api/pedidos?limite=1" },
  @{ Nombre = "PM-04 Estados de pedidos";     Url = "http://localhost:3005/pedidos/estados/catalogo"; Headers = @{ "x-usuario-id" = "1"; "x-usuario-rol" = "ADMIN" } },
  @{ Nombre = "PM-05 Recetas";                Url = "http://localhost:3006/api/recetas" },
  @{ Nombre = "PM-06 Preparacion";            Url = "http://localhost:3007/api/preparaciones" },
  @{ Nombre = "PM-07 Usuarios y seguridad";   Url = "http://localhost:3008/api/auth/me"; Esperado = 401 },
  @{ Nombre = "IV-06 Reporte de ventas";      Url = "http://localhost:3009/" },
  @{ Nombre = "IV-04/05/07 API agrupada";     Url = "http://127.0.0.1:3010/health" },
  @{ Nombre = "Frontend";                     Url = "http://localhost:5173/" }
)
foreach ($s in $Servicios) {
  $esperado = if ($s.Esperado) { $s.Esperado } else { 200 }
  try {
    $params = @{ Uri = $s.Url; UseBasicParsing = $true; TimeoutSec = 5 }
    if ($s.Headers) { $params.Headers = $s.Headers }
    $r = Invoke-WebRequest @params
    $codigo = [int]$r.StatusCode
  } catch {
    if ($_.Exception.Response) { $codigo = [int]$_.Exception.Response.StatusCode } else { $codigo = 0 }
  }
  if ($codigo -eq $esperado) {
    Write-Host ("[OK]    {0,-32} {1}" -f $s.Nombre, $s.Url) -ForegroundColor Green
  } elseif ($codigo -eq 0) {
    Write-Host ("[APAGADO] {0,-30} {1}" -f $s.Nombre, $s.Url) -ForegroundColor Red
  } else {
    Write-Host ("[HTTP {2}] {0,-29} {1}" -f $s.Nombre, $s.Url, $codigo) -ForegroundColor Yellow
  }
}
