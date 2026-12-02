import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Objects;

class Compras {
    public static void main(String[] args) throws Exception {
        String base = System.getenv().getOrDefault("COCINA_API_BASE", "http://127.0.0.1:3000/api");
        String token = Objects.requireNonNull(System.getenv("COCINA_API_TOKEN"), "Define COCINA_API_TOKEN");
        String ruta = "/reportes/compras?desde=2026-11-29&hasta=2026-11-29&proveedorId=2&estado=RECIBIDA_PARCIAL";
        HttpRequest peticion = HttpRequest.newBuilder(URI.create(base.replaceAll("/+$", "") + ruta))
                .header("Authorization", "Bearer " + token).timeout(Duration.ofSeconds(10)).GET().build();
        HttpResponse<String> respuesta = HttpClient.newHttpClient().send(peticion, HttpResponse.BodyHandlers.ofString());
        if (respuesta.statusCode() != 200) {
            throw new IllegalStateException("HTTP " + respuesta.statusCode() + " " + respuesta.body());
        }
        System.out.println(respuesta.body());
    }
}
