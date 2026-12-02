<?php
declare(strict_types=1);
$token = getenv('COCINA_API_TOKEN') ?: throw new RuntimeException('Define COCINA_API_TOKEN');
$base = rtrim(getenv('COCINA_API_BASE') ?: 'http://127.0.0.1:3000/api', '/');
$consulta = http_build_query(['desde' => '2026-11-29', 'hasta' => '2026-11-29', 'proveedorId' => 2, 'estado' => 'RECIBIDA_PARCIAL']);
$cliente = curl_init("$base/reportes/compras?$consulta");
curl_setopt_array($cliente, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10,
    CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token]]);
$respuesta = curl_exec($cliente);
if ($respuesta === false) throw new RuntimeException(curl_error($cliente));
$estado = curl_getinfo($cliente, CURLINFO_RESPONSE_CODE);
if ($estado !== 200) throw new RuntimeException("HTTP $estado $respuesta");
echo $respuesta, PHP_EOL;
