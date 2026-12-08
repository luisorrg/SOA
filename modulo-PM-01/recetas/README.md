# Módulo PM-05 — Recetas y Rendimientos

Microservicio backend desarrollado con **NestJS** y **TypeScript** bajo una **Arquitectura Orientada a Servicios (SOA)** para el ecosistema **Cocina Económica**.

Este módulo gestiona la ficha técnica de ingredientes por platillo y el cálculo automático de insumos escalados por porción, integrándose mediante HTTP con los servicios de **Platillos (PM-01)** e **Inventario (IV-01)** y persistiendo en la base de datos compartida **MySQL (`cocina_economica` / BD-01)**.

---

## 1. Responsabilidades y Reglas de Negocio

* **Gestión de recetas por platillo (`1:1`):** Registra y actualiza el rendimiento base en porciones y la lista de ingredientes requeridos para elaborar un platillo activo.
* **Validación de bebidas de reventa (Regla RN-15):** Consulta el catálogo de platillos antes de guardar o actualizar una receta; si el platillo tiene `tipo === 'BEBIDA'` o está desactivado (`activo === 0`), rechaza la operación (`400 Bad Request`).
* **Validación de insumos existentes:** Verifica en tiempo real contra el servicio de inventario (**IV-01**) que cada `ingredienteId` exista y esté activo antes de asociarlo a una receta.
* **Conversión automática de unidades:** Permite capturar cantidades en unidades de cocina (`g`, `ml`, `kg`, `l`, `pza`) y normaliza automáticamente los resultados hacia la unidad base de inventario (`kg`, `l`, `pza`) para facilitar el descuento de stock a **PM-06** e **IV-02**:
  * Gramos (`g`) $\rightarrow$ Kilogramos (`kg`) dividiendo entre $1000$.
  * Mililitros (`ml`) $\rightarrow$ Litros (`l`) dividiendo entre $1000$.
  * Piezas (`pza`) $\rightarrow$ Se mantienen sin conversión.
* **Escalado dinámico de rendimientos:** Calcula la cantidad exacta de cada insumo necesaria para producir $N$ porciones mediante la relación:
  $$\text{Cantidad Requerida} = \left(\frac{\text{Cantidad Base}}{\text{Rendimiento Base}}\right) \times \text{Porciones Solicitadas}$$

---

## 2. Arquitectura y Modo Híbrido (Real vs. Simulador)

El módulo desacopla su lógica de negocio mediante interfaces (`IPlatillosGateway`, `IInventarioGateway`, `IRecetasRepository`), permitiendo alternar entre los servicios reales del equipo o simuladores en memoria mediante variables de entorno:

| Componente | Variable de Control | Modo Real (`true`) | Modo Simulador (`false`) |
| :--- | :--- | :--- | :--- |
| **Catálogo de Platillos (PM-01)** | `USE_REAL_PM01` | Consume `GET /api/platillos/:id` en `modulo-PM-01/catalogo` (puerto 3010) | Usa platillos simulados en memoria |
| **Inventario (IV-01)** | `USE_REAL_IV01` | Consume `GET /api/ingredientes/:id` en `modulo-IV-01` | Usa ingredientes simulados en memoria |
| **Base de Datos (BD-01)** | `USE_REAL_DB` | Persiste en MySQL (`cocina_economica`) | Guarda recetas en memoria RAM |

---

## 3. Requisitos e Instalación

* **Node.js** v18 o superior.
* **MySQL 8.0+** (opcional si se ejecuta con `USE_REAL_DB=false`).

1. Ingresar a la carpeta del módulo e instalar dependencias:
   ```bash
   cd modulo-PM-05
   npm install
   ```

2. Crear el archivo de configuración local a partir de la plantilla:
   ```bash
   cp .env.example .env
   ```

3. Configurar las variables en `.env`:
   ```env
   PORT=3005
   CORS_ORIGIN=http://localhost:5173

   # Interruptores SOA (true = servicio/BD real, false = simulador en memoria)
   USE_REAL_IV01=true
   USE_REAL_PM01=true
   USE_REAL_DB=false

   # URLs de servicios externos
   # PM-01 (catálogo) corre en 3010 por defecto; IV-01 conserva 3000.
   # Si dos servicios comparten puerto en la misma PC, cambia el puerto de uno en su .env.
   IV01_BASE_URL=http://localhost:3000/api
   PM01_BASE_URL=http://localhost:3010/api

   # Base de datos compartida (cocina_economica)
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=tu_password
   DB_NAME=cocina_economica
   DB_SSL=false
   ```

4. Levantar el servidor en modo desarrollo:
   ```bash
   npm run start:dev
   ```
   El servicio quedará disponible en: **`http://localhost:3005/api`**

---

## 4. Endpoints REST (`/api/recetas`)

Todas las rutas utilizan el prefijo global `/api` y reciben/devuelven objetos JSON con identificadores numéricos (`INT UNSIGNED`).

### Crear o actualizar una receta
* **Método y Ruta:** `POST /api/recetas`
* **Cuerpo de la petición (`Body`):**
  ```json
  {
    "platilloId": 1,
    "rendimientoPorciones": 4,
    "notas": "Sofreír primero la cebolla y el ajo antes de incorporar la carne.",
    "ingredientes": [
      {
        "ingredienteId": 1,
        "cantidad": 800,
        "unidad": "g"
      },
      {
        "ingredienteId": 2,
        "cantidad": 250,
        "unidad": "ml"
      }
    ]
  }
  ```
* **Respuesta exitosa (`201 Created`):** Devuelve la ficha completa de la receta con nombres resueltos desde PM-01/IV-01 y cantidades convertidas a unidades base (`kg`, `l`, `pza`).

### Listar todas las recetas registradas
* **Método y Ruta:** `GET /api/recetas`
* **Respuesta exitosa (`200 OK`):** Arreglo con todas las recetas activas y el detalle de sus ingredientes.

### Consultar la receta de un platillo específico
* **Método y Ruta:** `GET /api/recetas/platillo/:platilloId`
* **Ejemplo:** `GET /api/recetas/platillo/1`
* **Respuesta exitosa (`200 OK`):** Ficha técnica de la receta asociada al platillo. Devuelve `404 Not Found` si el platillo aún no tiene receta registrada.

### Calcular insumos escalados por cantidad de porciones
* **Método y Ruta:** `GET /api/recetas/platillo/:platilloId/calcular?porciones=10`
* **Parámetros de consulta:** `porciones` (entero mayor a $0$; si se omite, toma $1$ porción por defecto).
* **Respuesta exitosa (`200 OK`):**
  ```json
  {
    "platilloId": 1,
    "nombrePlatillo": "Guisado de Res con Papas",
    "rendimientoBase": 4,
    "porcionesSolicitadas": 10,
    "factorEscala": 2.5,
    "insumosRequeridos": [
      {
        "ingredienteId": 1,
        "nombreIngrediente": "Carne de res",
        "cantidadRequeridaBase": 2,
        "unidadBase": "kg"
      }
    ]
  }
  ```

---

## 5. Estructura del Proyecto

```text
modulo-PM-05/
├── src/
│   ├── database/
│   │   └── mysql.provider.ts                  # Pool de conexiones MySQL (BD-01)
│   ├── recetas/
│   │   ├── dto/
│   │   │   └── create-receta.dto.ts           # Validaciones de entrada con class-validator
│   │   ├── interfaces/
│   │   │   ├── external-services.interface.ts # Contratos SOA para PM-01, IV-01 y BD-01
│   │   │   └── receta.interface.ts            # Modelos de dominio y unidades
│   │   ├── providers/
│   │   │   ├── http-inventario.gateway.ts     # Conector HTTP real hacia IV-01
│   │   │   ├── http-platillos.gateway.ts      # Conector HTTP real hacia PM-01 (modulo-PM-01/catalogo)
│   │   │   ├── memory-recetas.repository.ts   # Repositorio en memoria para pruebas locales
│   │   │   ├── mock-external.providers.ts     # Simuladores de PM-01 e IV-01
│   │   │   └── mysql-recetas.repository.ts    # Repositorio MySQL transaccional (BD-01)
│   │   ├── recetas.controller.ts              # Controlador REST (/api/recetas)
│   │   ├── recetas.module.ts                  # Inyección dinámica de dependencias
│   │   └── recetas.service.ts                 # Lógica de negocio, RN-15 y conversión de unidades
│   ├── app.module.ts
│   └── main.ts                                # Arranque en puerto 3005, CORS y prefijo /api
├── .env.example                               # Plantilla de variables de entorno
├── package.json
└── README.md
```