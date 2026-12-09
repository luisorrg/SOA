# Crea la base cocina_economica, el usuario cocina_api, las tablas (migraciones)
# y los datos de prueba, en un solo paso. Pide la contraseña de root de MySQL una vez.
#   powershell -ExecutionPolicy Bypass -File .\05-SCRIPTS\preparar-base-de-datos.ps1
#   (opcional) -Usuario root -Servidor localhost -Puerto 3306 -SinDatosDePrueba
param(
  [string]$Usuario = "root",
  [string]$Servidor = "localhost",
  [int]$Puerto = 3306,
  [switch]$SinDatosDePrueba
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Base = Join-Path $Root "03-BASE-DE-DATOS/CANONICA-PROPUESTA"

$mysql = Get-Command mysql -ErrorAction SilentlyContinue
if (!$mysql) {
  $candidatos = Get-ChildItem "C:\Program Files\MySQL" -Recurse -Filter mysql.exe -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($candidatos) { $mysql = $candidatos.FullName } else {
    throw "No se encontró mysql.exe. Agrega 'C:\Program Files\MySQL\MySQL Server 8.x\bin' al PATH o ejecuta los SQL desde MySQL Workbench (ver README)."
  }
} else { $mysql = $mysql.Source }

$archivos = @((Join-Path $PSScriptRoot "crear-base-y-usuario.sql"))
$archivos += Get-ChildItem (Join-Path $Base "migraciones") -Filter *.sql | Sort-Object Name | ForEach-Object FullName
if (!$SinDatosDePrueba) {
  $archivos += Get-ChildItem (Join-Path $Base "datos_prueba") -Filter "0*.sql" | Sort-Object Name | ForEach-Object FullName
}

# Se juntan en un archivo UTF-8 (sin BOM) para conservar acentos y pedir la contraseña una sola vez.
$contenido = New-Object System.Text.StringBuilder
foreach ($archivo in $archivos) {
  [void]$contenido.AppendLine("-- ===== $([IO.Path]::GetFileName($archivo)) =====")
  [void]$contenido.AppendLine([IO.File]::ReadAllText($archivo, [Text.Encoding]::UTF8))
  if ($archivo -like "*crear-base-y-usuario.sql") { [void]$contenido.AppendLine("USE cocina_economica;") }
}
$temporal = Join-Path $env:TEMP "cocina_economica_instalacion.sql"
[IO.File]::WriteAllText($temporal, $contenido.ToString(), (New-Object Text.UTF8Encoding $false))

Write-Host "Se ejecutarán $($archivos.Count) archivos SQL en $Servidor`:$Puerto con el usuario $Usuario." -ForegroundColor Cyan
cmd /c "`"$mysql`" --default-character-set=utf8mb4 -h $Servidor -P $Puerto -u $Usuario -p < `"$temporal`""
if ($LASTEXITCODE -ne 0) { throw "MySQL devolvió un error. Revisa el mensaje anterior." }
Remove-Item $temporal -ErrorAction SilentlyContinue
Write-Host "Base de datos lista. Verificación opcional: datos_prueba/verificacion.sql debe devolver 0 filas por consulta." -ForegroundColor Green
