# SOA

Sistema de cocina económica.

Repositorio central para el desarrollo e integración de los módulos del proyecto.

## Servicios

| Servicio | Carpeta | Puerto por defecto | Responsabilidad |
|---|---|---|---|
| **PM-01 · Catálogo de platillos** | `modulo-PM-01/catalogo` | 3010 | Registrar, editar, consultar, desactivar y reactivar platillos con precio y disponibilidad |
| **PM-05 · Recetas y rendimientos** | `modulo-PM-01/recetas` | 3005 | Recetas por platillo y cálculo de insumos escalados |
| **Ventas / BD-03 (legado)** | `modulo-PM-01/ventas` | 3000 | Usuarios, ventas, pagos y facturas (primera implementación) |
| **PM-07 · Ventas, usuarios y auth** | `modulo-PM-07` | 3000 | Servicio vigente de usuarios, ventas, facturación y autenticación JWT |

## Base de datos

El esquema es único y compartido por todos los módulos: `base-de-datos/`. Incluye migraciones ordenadas y datos de prueba. Consulta `base-de-datos/README.md` para el orden de ejecución, las convenciones y el diagrama relacional.

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS cocina_economica CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
for f in base-de-datos/migraciones/*.sql; do mysql -u root -p cocina_economica < "$f"; done
for f in base-de-datos/datos_prueba/0*.sql; do mysql -u root -p cocina_economica < "$f"; done
```

## Regla de catálogo

Un platillo **no se borra**: se desactiva (`activo = 0`, `disponible = 0`) y se conserva en el histórico de pedidos. Los pedidos nuevos deben consultar `GET /api/platillos?soloVendibles=true`; el detalle por ID sigue devolviendo platillos desactivados para auditoría y para validaciones de otros módulos (p. ej. recetas).
