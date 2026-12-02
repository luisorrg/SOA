import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

val token = requireNotNull(System.getenv("COCINA_API_TOKEN")) { "Define COCINA_API_TOKEN" }
val base = System.getenv("COCINA_API_BASE") ?: "http://127.0.0.1:3000/api"
val ruta = "/reportes/compras?desde=2026-11-29&hasta=2026-11-29&proveedorId=2&estado=RECIBIDA_PARCIAL"
val peticion = HttpRequest.newBuilder(URI.create(base.trimEnd('/') + ruta))
    .timeout(Duration.ofSeconds(10)).header("Authorization", "Bearer $token").GET().build()
val respuesta = HttpClient.newHttpClient().send(peticion, HttpResponse.BodyHandlers.ofString())
check(respuesta.statusCode() == 200) { "HTTP ${respuesta.statusCode()} ${respuesta.body()}" }
println(respuesta.body())
