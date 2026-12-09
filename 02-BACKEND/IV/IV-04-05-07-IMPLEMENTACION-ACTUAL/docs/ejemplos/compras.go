package main

import (
  "fmt"
  "io"
  "log"
  "net/http"
  "os"
  "strings"
  "time"
)

func main() {
  token := os.Getenv("COCINA_API_TOKEN")
  if token == "" { log.Fatal("Define COCINA_API_TOKEN") }
  base := os.Getenv("COCINA_API_BASE")
  if base == "" { base = "http://127.0.0.1:3000/api" }
  ruta := "/reportes/compras?desde=2026-11-29&hasta=2026-11-29&proveedorId=2&estado=RECIBIDA_PARCIAL"
  peticion, err := http.NewRequest(http.MethodGet, strings.TrimRight(base, "/")+ruta, nil)
  if err != nil { log.Fatal(err) }
  peticion.Header.Set("Authorization", "Bearer "+token)
  cliente := &http.Client{Timeout: 10*time.Second}
  respuesta, err := cliente.Do(peticion)
  if err != nil { log.Fatal(err) }
  defer respuesta.Body.Close()
  cuerpo, err := io.ReadAll(respuesta.Body)
  if err != nil { log.Fatal(err) }
  if respuesta.StatusCode != http.StatusOK { log.Fatalf("HTTP %d %s", respuesta.StatusCode, cuerpo) }
  fmt.Println(string(cuerpo))
}
