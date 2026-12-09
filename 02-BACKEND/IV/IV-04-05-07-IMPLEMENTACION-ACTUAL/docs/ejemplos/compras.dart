import 'dart:convert';
import 'dart:io';

Future<void> main() async {
  final token = Platform.environment['COCINA_API_TOKEN'];
  if (token == null || token.isEmpty) throw StateError('Define COCINA_API_TOKEN');
  final base = Platform.environment['COCINA_API_BASE'] ?? 'http://127.0.0.1:3000/api';
  final url = Uri.parse('${base.replaceFirst(RegExp(r'/+$'), '')}/reportes/compras')
      .replace(queryParameters: {'desde': '2026-11-29', 'hasta': '2026-11-29', 'proveedorId': '2', 'estado': 'RECIBIDA_PARCIAL'});
  final cliente = HttpClient()..connectionTimeout = const Duration(seconds: 10);
  try {
    final peticion = await cliente.getUrl(url);
    peticion.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
    final respuesta = await peticion.close().timeout(const Duration(seconds: 10));
    final cuerpo = await utf8.decoder.bind(respuesta).join().timeout(const Duration(seconds: 10));
    if (respuesta.statusCode != HttpStatus.ok) throw HttpException('HTTP ${respuesta.statusCode} $cuerpo');
    stdout.writeln(cuerpo);
  } finally {
    cliente.close(force: true);
  }
}
