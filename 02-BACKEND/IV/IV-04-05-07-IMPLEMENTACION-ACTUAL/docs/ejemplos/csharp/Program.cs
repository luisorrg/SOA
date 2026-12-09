using System.Net.Http.Headers;

var baseUrl = Environment.GetEnvironmentVariable("COCINA_API_BASE") ?? "http://127.0.0.1:3000/api";
var token = Environment.GetEnvironmentVariable("COCINA_API_TOKEN") ?? throw new InvalidOperationException("Define COCINA_API_TOKEN");
using var cliente = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };
cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
var ruta = "/reportes/compras?desde=2026-11-29&hasta=2026-11-29&proveedorId=2&estado=RECIBIDA_PARCIAL";
using var respuesta = await cliente.GetAsync(baseUrl.TrimEnd('/') + ruta);
var cuerpo = await respuesta.Content.ReadAsStringAsync();
if (!respuesta.IsSuccessStatusCode) throw new HttpRequestException($"HTTP {(int)respuesta.StatusCode} {cuerpo}");
Console.WriteLine(cuerpo);
