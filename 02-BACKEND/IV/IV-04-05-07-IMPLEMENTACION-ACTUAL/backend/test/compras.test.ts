import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { FiltroCompras } from '../src/compras/compras.dto';
import { criteriosCompras } from '../src/compras/compras.service';

// Verifica las validaciones y la construcción de filtros del reporte.
describe('Filtros del reporte de compras', () => {
  it('aplica extremos inclusivos, proveedor y estado con parámetros separados', () => {
    const filtro = plainToInstance(FiltroCompras, {
      desde: '2026-11-29',
      hasta: '2026-11-29',
      proveedorId: '2',
      estado: 'RECIBIDA_PARCIAL',
    });

    assert.equal(validateSync(filtro).length, 0);

    // Comprueba que los valores se mantienen separados de la sentencia SQL.
    assert.deepEqual(criteriosCompras(filtro), {
      where: 'WHERE c.fecha >= ? AND c.fecha <= ? AND c.proveedor_id = ? AND c.estado = ?',
      valores: ['2026-11-29', '2026-11-29', 2, 'RECIBIDA_PARCIAL'],
    });
  });

  it('permite periodos abiertos y consultar sin filtros', () => {
    assert.deepEqual(criteriosCompras(new FiltroCompras()), {
      where: '',
      valores: [],
    });

    const filtro = plainToInstance(FiltroCompras, { hasta: '2026-11-29' });

    assert.deepEqual(criteriosCompras(filtro), {
      where: 'WHERE c.fecha <= ?',
      valores: ['2026-11-29'],
    });
  });

  it('rechaza periodos invertidos, fechas inexistentes y estados u ordenaciones desconocidos', () => {
    const invertido = plainToInstance(FiltroCompras, {
      desde: '2026-11-29',
      hasta: '2026-11-28',
    });

    assert.throws(() => criteriosCompras(invertido), BadRequestException);

    // Comprueba el rechazo de parámetros inválidos y valores fuera de rango.
    for (const valores of [
      { desde: '2026-02-29' },
      { hasta: '2026-11-29T01:00:00Z' },
      { orden: 'proveedor' },
      { direccion: 'x' },
      { estado: 'ENTREGADA' },
      { limite: 101 },
      { pagina: 0 },
      { proveedorId: -1 },
    ]) {
      assert.ok(validateSync(plainToInstance(FiltroCompras, valores)).length > 0);
    }
  });
});