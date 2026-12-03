<div align="center">

# 🍽️ BD-03 | Cocina económica

### Backend REST para la gestión de usuarios, ventas, pagos, facturas y comprobantes

**NestJS · TypeScript · MySQL 8**

[![NestJS](https://img.shields.io/badge/NestJS-Backend-ea2845?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Tipado-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![API REST](https://img.shields.io/badge/API-REST-2ea44f)]()

</div>

---

## 📌 Descripción

BD-03 es el módulo backend del proyecto **Cocina económica**. Proporciona servicios REST para administrar usuarios y operaciones relacionadas con ventas, pagos, facturación y comprobantes.

El proyecto está desarrollado con **NestJS y TypeScript**, y utiliza **MySQL 8** como sistema de base de datos. Está pensado para integrarse con el frontend desarrollado con React + Vite y con los módulos que conforman el sistema.

## 📚 Contenido

- [Tecnologías](#-tecnologías)
- [Estructura del repositorio](#-estructura-del-repositorio)
- [Instalación](#-instalación)
- [Configuración de la base de datos](#️-configuración-de-la-base-de-datos)
- [Variables de entorno](#-variables-de-entorno)
- [Ejecución](#️-ejecución)
- [Endpoints disponibles](#-endpoints-disponibles)
- [Ejemplos de peticiones](#-ejemplos-de-peticiones)
- [Integración con React + Vite](#-integración-con-react--vite)
- [Relaciones principales](#-relaciones-principales)
- [Consideraciones de integración](#️-consideraciones-de-integración)

## 🧰 Tecnologías

| Tecnología | Uso |
|---|---|
| NestJS | Framework para construir la API |
| TypeScript | Lenguaje principal |
| MySQL 8 | Base de datos relacional |
| `mysql2` | Conexión con MySQL |
| `bcrypt` | Hash de contraseñas |
| React + Vite | Integración con el frontend |

## 🗂️ Estructura del repositorio

```text
modulo-BC-03/
├── database/            (esquema unificado: ver base-de-datos/)
├── src/
│   ├── usuarios/
│   ├── ventas/
│   ├── facturas/
│   └── ...
├── test/
├── .env
├── .gitignore
├── package.json
├── nest-cli.json
└── README.md
```

> La estructura anterior es una guía de navegación. Consulta las carpetas del repositorio para ver los archivos y módulos exactos disponibles en la versión actual.

## 🚀 Instalación

### 1. Requisitos previos

Antes de comenzar, asegúrate de tener instalado:

- [Node.js](https://nodejs.org/) (versión LTS recomendada).
- npm (se instala junto con Node.js).
- MySQL 8 o un servicio compatible.
- Git.

Verifica las instalaciones:

```bash
node -v
npm -v
git --version
```

### 2. Clonar el repositorio

```bash
git clone https://github.com/codiegoo/modulo-BC-03.git
cd modulo-BC-03
```

### 3. Instalar dependencias

Si vas a trabajar directamente sobre este repositorio:

```bash
npm install
```

Si estás incorporando el módulo a un proyecto NestJS nuevo, puedes crear el proyecto e instalar las dependencias base:

```bash
npm install -g @nestjs/cli
nest new bd03-api
cd bd03-api
npm install mysql2 bcrypt
npm install -D @types/bcrypt
```

Después, integra los archivos de `src/` y los recursos de base de datos correspondientes.

## 🗄️ Configuración de la base de datos

El esquema ya no vive en este repositorio por separado: se usa el **esquema unificado** de los tres módulos (BD-01, BD-02, BD-03), en la carpeta `base-de-datos/` compartida por el equipo. Copia esa carpeta en `database/` o ejecútala desde donde esté:

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS cocina_economica CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
for f in base-de-datos/migraciones/*.sql base-de-datos/datos_prueba/0*.sql; do
  mysql -u root -p cocina_economica < "$f"
done
```

`01_bd03.sql` y `02_integracion_bd01.sql` se eliminaron: la FK `ventas.pedido_id -> pedidos.id` ya la crea `090_bd03_ventas_pagos_facturacion.sql` (todas las llaves son `INT UNSIGNED`).

## 🔐 Variables de entorno

Configura las credenciales de conexión en el archivo `.env` de acuerdo con tu entorno:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=tu_password
DB_NAME=cocina_economica
DB_SSL=false
```

Si el repositorio proporciona un archivo `.env.example`, úsalo como plantilla y conserva los nombres de variables que espera el código.

**Seguridad:** no subas credenciales reales, contraseñas ni archivos `.env` al repositorio. Utiliza `.env.example` con valores de ejemplo.

## ▶️ Ejecución

Inicia el servidor en modo desarrollo:

```bash
npm run start:dev
```

La API estará disponible, de acuerdo con la configuración predeterminada, en:

```text
http://localhost:3000
```

## 🔌 Endpoints disponibles

La siguiente tabla resume las rutas documentadas para el módulo:

| Método | Endpoint | Descripción |
|:---:|---|---|
| `POST` | `/api/usuarios` | Crear usuario |
| `GET` | `/api/usuarios` | Listar usuarios |
| `GET` | `/api/usuarios/:id` | Consultar usuario por ID |
| `PATCH` | `/api/usuarios/:id/estado` | Activar o desactivar usuario |
| `POST` | `/api/ventas` | Registrar venta desde pedido |
| `GET` | `/api/ventas` | Listar ventas |
| `GET` | `/api/ventas/:id` | Consultar venta y pagos |
| `POST` | `/api/ventas/:id/pagos` | Registrar pago |
| `POST` | `/api/facturas` | Crear factura de venta pagada |
| `GET` | `/api/facturas` | Listar facturas |
| `GET` | `/api/facturas/:id` | Consultar factura |
| `POST` | `/api/ventas/:ventaId/comprobantes` | Emitir ticket o recibo |
| `GET` | `/api/ventas/:ventaId/comprobantes` | Consultar comprobantes |
| `POST` | `/api/platillos` | Registrar platillo (precio y disponibilidad) |
| `GET` | `/api/platillos` | Listar platillos (`tipo`, `disponible`, `activo`) |
| `GET` | `/api/platillos/:id` | Consultar platillo |
| `PUT` | `/api/platillos/:id` | Editar platillo (incluye precio y disponibilidad) |
| `PATCH` | `/api/platillos/:id/disponibilidad` | Marcar disponible/agotado |
| `PATCH` | `/api/platillos/:id/desactivar` | Desactivar platillo (borrado lógico) |
| `PATCH` | `/api/platillos/:id/reactivar` | Reactivar platillo |
| `GET` | `/api/platillos/:id/componentes` | Consultar componentes de un combo |
| `PUT` | `/api/platillos/:id/componentes` | Reemplazar componentes de un combo |

## 📦 Ejemplos de peticiones

### Crear usuario

`POST /api/usuarios`

```json
{
  "nombre": "Ana López",
  "correo": "ana@cocina.test",
  "password": "ClaveSegura123",
  "rolId": 2,
  "telefono": "6681234567"
}
```

### Registrar venta

`POST /api/ventas`

```json
{
  "pedidoId": 1,
  "usuarioId": 2,
  "clienteId": null,
  "descuento": 0
}
```

> El backend toma subtotal y partidas de `pedidos_partidas` (BD-01) y los copia a `venta_partidas`; el navegador no envía importes.

### Registrar pago

`POST /api/ventas/:id/pagos`

```json
{
  "usuarioId": 2,
  "metodo": "EFECTIVO",
  "monto": 190,
  "referencia": "Caja-01"
}
```

### Crear factura

`POST /api/facturas`

```json
{
  "ventaId": 1,
  "usuarioId": 1,
  "rfcReceptor": "XAXX010101000",
  "razonSocial": "PUBLICO EN GENERAL"
}
```

### Crear comprobante

`POST /api/ventas/:ventaId/comprobantes`

```json
{
  "usuarioId": 2,
  "pagoId": 3,
  "tipo": "TICKET",
  "contenido": {
    "nota": "Consumo en mostrador"
  }
}
```

### Catálogo de platillos

`POST /api/platillos`

```json
{
  "nombre": "Taco de guisado",
  "tipo": "GUISO",
  "precio": 19.99,
  "descripcion": "Con arroz y salsa",
  "disponible": true
}
```

`tipo` acepta `GUISO`, `INDIVIDUAL`, `BEBIDA` o `COMBO`. El precio debe ser mayor que cero y tener máximo dos decimales; se rechazan importes que excedan `DECIMAL(10,2)`.

`PUT /api/platillos/:id` acepta los mismos campos y actualiza precio y disponibilidad en una sola petición. Si se omite `disponible`, se conserva el valor actual.

`PATCH /api/platillos/:id/reactivar` devuelve el platillo al catálogo (por defecto disponible). Admite `{ "disponible": false }` para reactivarlo como agotado.

Componentes de un combo:

`PUT /api/platillos/:comboId/componentes`

```json
{
  "componentes": [
    { "platilloId": 2, "cantidad": 2 },
    { "platilloId": 3 }
  ]
}
```

Reemplaza el conjunto completo de componentes. Solo aplica a platillos `COMBO`; los componentes deben existir, estar activos y no ser otro combo. `cantidad` es opcional y vale `1` por defecto.

## 🔗 Integración con React + Vite

En el proyecto frontend, crea un archivo `.env`:

```env
VITE_API_URL=http://localhost:3000
```

Reinicia Vite después de modificar las variables de entorno.

Ejemplo de cliente HTTP:

```typescript
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message ?? `Error HTTP ${response.status}`);
  }

  return data as T;
}

// Ejemplo de uso:
const usuarios = await api('/api/usuarios');
```

## 🧩 Relaciones principales

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : asigna
    USUARIOS ||--o{ VENTAS : registra
    CLIENTES o|--o{ VENTAS : realiza
    PEDIDOS ||--o| VENTAS : origina
    VENTAS ||--|{ VENTA_PARTIDAS : copia
    PEDIDOS_PARTIDAS ||--o| VENTA_PARTIDAS : congela
    VENTAS ||--o{ PAGOS : recibe
    VENTAS ||--o{ COMPROBANTES : genera
    PAGOS o|--o{ COMPROBANTES : ampara
    VENTAS ||--o| FACTURAS : puede_generar
```

El diagrama completo de los tres módulos está en `base-de-datos/README.md`.

## ⚠️ Consideraciones de integración

Este módulo es una base de desarrollo. Antes de utilizarlo en producción, considera lo siguiente:

- **Autenticación:** falta completar login, JWT y guards de roles. No expongas rutas administrativas sin protección.
- **Cálculo de ventas:** no confíes en importes enviados por el navegador. Consulta el pedido de BD-01 y calcula los importes en el backend.
- **Contrato entre módulos:** ya unificado en `base-de-datos/` (llaves `INT UNSIGNED`, estados en MAYÚSCULAS, columnas `creado_en` / `actualizado_en`).
- **Bebidas (INT-06):** al quedar una venta `PAGADA`, el backend debe llamar a `POST /consumos` de inventario con la llave `venta-{id}-bebidas` para los platillos que tienen `ingrediente_id`.
- **CFDI:** el registro de una factura en la base de datos no equivale al timbrado fiscal ante el SAT. Para facturación real se necesita integrar un PAC autorizado.
- **Validaciones y pruebas:** incorpora DTOs con `class-validator`, pruebas automatizadas y manejo centralizado de errores.

---

<div align="center">

**BD-03 | Cocina económica**

Backend REST · NestJS · TypeScript · MySQL 8

<sub>Repositorio: <a href="https://github.com/codiegoo/modulo-BC-03">github.com/codiegoo/modulo-BC-03</a></sub>

</div>
