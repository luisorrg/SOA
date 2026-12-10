import { NotFoundException } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { ActualizarClienteDto, Cliente, CrearClienteDto, FiltroClientesDto, ListaClientes } from './clientes.dto';

type Fila<T> = T & RowDataPacket;
type ClienteLeido = Omit<Cliente, 'activo' | 'datosFiscalesCompletos'> & { activo: number };

const columnas = `
  c.id, c.nombre, c.rfc, c.razon_social AS razonSocial, c.regimen_fiscal AS regimenFiscal,
  c.codigo_postal AS codigoPostal, c.uso_cfdi AS usoCfdi, c.correo, c.telefono, c.activo,
  CAST(c.creado_en AS CHAR) AS creadoEn,
  (SELECT COUNT(*) FROM ventas v WHERE v.cliente_id = c.id) AS ventas
`;

// Columnas que se pueden escribir y su nombre en la tabla.
const CAMPOS = {
  nombre: 'nombre',
  rfc: 'rfc',
  razonSocial: 'razon_social',
  regimenFiscal: 'regimen_fiscal',
  codigoPostal: 'codigo_postal',
  usoCfdi: 'uso_cfdi',
  correo: 'correo',
  telefono: 'telefono',
} as const;

export function aCliente(fila: ClienteLeido): Cliente {
  return {
    ...fila,
    ventas: Number(fila.ventas ?? 0),
    activo: Number(fila.activo) === 1,
    datosFiscalesCompletos: Boolean(fila.rfc && fila.razonSocial && fila.regimenFiscal && fila.codigoPostal),
  };
}

export async function listarClientes(cn: PoolConnection, filtro: FiltroClientesDto): Promise<ListaClientes> {
  const condiciones: string[] = [];
  const valores: (string | number)[] = [];

  if (filtro.buscar) {
    const patron = `%${filtro.buscar.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
    condiciones.push('(c.nombre LIKE ? OR c.razon_social LIKE ? OR c.rfc LIKE ? OR c.correo LIKE ? OR c.telefono LIKE ?)');
    valores.push(patron, patron, patron, patron, patron);
  }

  if (filtro.activo) {
    condiciones.push('c.activo = ?');
    valores.push(filtro.activo === 'true' ? 1 : 0);
  }

  const where = condiciones.length ? ` WHERE ${condiciones.join(' AND ')}` : '';

  const [[conteo]] = await cn.execute<Fila<{ total: number }>[]>(
    `SELECT COUNT(*) AS total FROM clientes c${where}`,
    valores,
  );

  const [filas] = await cn.execute<Fila<ClienteLeido>[]>(
    `SELECT ${columnas} FROM clientes c${where}
    ORDER BY c.activo DESC, c.nombre ASC, c.id ASC
    LIMIT ? OFFSET ?`,
    [...valores, String(filtro.limite), String((filtro.pagina - 1) * filtro.limite)],
  );

  return {
    datos: filas.map(aCliente),
    pagina: filtro.pagina,
    limite: filtro.limite,
    total: Number(conteo.total),
  };
}

export async function obtenerCliente(cn: PoolConnection, id: number, bloquear = false): Promise<Cliente> {
  const [[fila]] = await cn.execute<Fila<ClienteLeido>[]>(
    `SELECT ${columnas} FROM clientes c WHERE c.id = ?${bloquear ? ' FOR UPDATE' : ''}`,
    [id],
  );

  if (!fila) {
    throw new NotFoundException('El cliente no existe.');
  }

  return aCliente(fila);
}

// Otro cliente activo con el mismo RFC (los genéricos del SAT pueden repetirse).
export async function clienteConRfc(cn: PoolConnection, rfc: string, excepto?: number): Promise<{ id: number; nombre: string } | undefined> {
  const [[fila]] = await cn.execute<Fila<{ id: number; nombre: string }>[]>(
    `SELECT id, nombre FROM clientes
    WHERE rfc = ? AND activo = 1 AND id <> ? AND rfc NOT IN ('XAXX010101000', 'XEXX010101000')
    LIMIT 1`,
    [rfc, excepto ?? 0],
  );

  return fila;
}

export async function insertarCliente(cn: PoolConnection, datos: CrearClienteDto): Promise<number> {
  const [resultado] = await cn.execute<ResultSetHeader>(
    `INSERT INTO clientes (nombre, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, correo, telefono)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      datos.nombre,
      datos.rfc ?? null,
      datos.razonSocial ?? null,
      datos.regimenFiscal ?? null,
      datos.codigoPostal ?? null,
      datos.usoCfdi ?? null,
      datos.correo ?? null,
      datos.telefono ?? null,
    ],
  );

  return resultado.insertId;
}

export async function actualizarCliente(cn: PoolConnection, id: number, cambios: ActualizarClienteDto): Promise<void> {
  const asignaciones: string[] = [];
  const valores: (string | number | null)[] = [];

  for (const [campo, columna] of Object.entries(CAMPOS) as [keyof typeof CAMPOS, string][]) {
    const valor = cambios[campo];

    // El nombre es obligatorio: un null se ignora en lugar de borrarlo.
    if (valor === undefined || (campo === 'nombre' && valor === null)) {
      continue;
    }

    asignaciones.push(`${columna} = ?`);
    valores.push(valor);
  }

  if (cambios.activo !== undefined) {
    asignaciones.push('activo = ?');
    valores.push(cambios.activo ? 1 : 0);
  }

  if (!asignaciones.length) {
    return;
  }

  await cn.execute(`UPDATE clientes SET ${asignaciones.join(', ')} WHERE id = ?`, [...valores, id]);
}
