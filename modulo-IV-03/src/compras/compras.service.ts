import { Injectable } from '@nestjs/common';
import { IdempotenciaService } from '../comun/idempotencia.service.js';
import type { ResultadoIdempotente } from '../comun/idempotencia.js';
import { conflicto, noEncontrado, solicitudInvalida } from '../comun/errores.js';
import { LockService } from '../comun/locks.js';
import { Iv02Client } from '../iv02/iv02.client.js';
import { ComprasRepositorio } from './compras.repositorio.js';
import {
  construirPayloadIv02,
  estadoRecepcion,
  validarCancelacion,
  validarCreacion,
  validarRecepcion,
} from './compras.reglas.js';
import type { CompraDetalle, CompraListado } from './compras.tipos.js';
import type { CancelarCompra, FiltrosCompras, NuevaCompra, RecepcionCompra } from './compras.validacion.js';

@Injectable()
export class ComprasService {
  constructor(
    private readonly repo: ComprasRepositorio,
    private readonly idempotencia: IdempotenciaService,
    private readonly iv02: Iv02Client,
    private readonly locks: LockService,
  ) {}

  crear(llave: string, compra: NuevaCompra): Promise<ResultadoIdempotente<CompraDetalle>> {
    return this.idempotencia.ejecutar(llave, 'CREAR_COMPRA', compra, async (conn) => {
      const proveedor = await this.repo.obtenerProveedor(conn, compra.proveedorId);
      const usuario = await this.repo.obtenerUsuario(conn, compra.usuarioId);
      const ingredientes = await this.repo.obtenerIngredientes(
        conn,
        compra.partidas.map((partida) => partida.ingredienteId),
      );
      const unidades = await this.repo.cargarUnidades(conn);

      validarCreacion(compra, { proveedor, usuario, ingredientes, unidades });
      return this.repo.crear(conn, compra);
    });
  }

  async listar(filtros: FiltrosCompras): Promise<{
    datos: CompraListado[];
    pagina: number;
    limite: number;
    total: number;
  }> {
    const { datos, total } = await this.repo.listar(filtros);
    return { datos, pagina: filtros.pagina, limite: filtros.limite, total };
  }

  async obtener(id: number): Promise<CompraDetalle> {
    const compra = await this.repo.detallePorId(id);
    if (!compra) throw noEncontrado('COMPRA_NO_ENCONTRADA', `No existe la compra ${id}.`);
    return compra;
  }

  cancelar(id: number, datos: CancelarCompra): Promise<CompraDetalle> {
    return this.locks.conLockDeRecepcion(id, async () => {
      const compra = await this.repo.obtenerEstadoPorId(id);
      const usuario = await this.repo.obtenerUsuarioPorId(datos.usuarioId);
      const lotes = await this.repo.contarLotesPorId(id);

      validarCancelacion(compra, usuario, lotes);
      return this.repo.cancelar(id);
    });
  }

  recibir(id: number, llave: string, datos: RecepcionCompra): Promise<ResultadoIdempotente<CompraDetalle>> {
    return this.locks.conLockDeRecepcion(id, async () => {
      // Reintento con la misma llave: devolver la respuesta guardada sin volver a IV-02.
      const previo = await this.idempotencia.buscar<CompraDetalle>(llave, 'RECEPCION_COMPRA', datos);
      if (previo) return previo;

      const compra = await this.repo.obtenerEstadoPorId(id);
      if (!compra) throw noEncontrado('COMPRA_NO_ENCONTRADA', `No existe la compra ${id}.`);
      if (compra.estado === 'RECIBIDA' || compra.estado === 'RECIBIDA_PARCIAL') {
        throw conflicto('COMPRA_YA_RECIBIDA', `La compra ${id} ya fue recibida (${compra.estado}).`);
      }
      if (compra.estado !== 'REGISTRADA') {
        throw conflicto('COMPRA_NO_RECIBIBLE', `La compra ${id} está en estado ${compra.estado} y no se puede recibir.`);
      }

      const usuario = await this.repo.obtenerUsuarioPorId(datos.usuarioId);
      if (!usuario || !usuario.activo) {
        throw solicitudInvalida('USUARIO_INVALIDO', `El usuario ${datos.usuarioId} no existe o está inactivo.`);
      }

      const partidas = await this.repo.partidasParaRecepcion(id);
      const lineas = validarRecepcion(partidas, datos);
      const estado = estadoRecepcion(partidas, lineas);
      const payload = construirPayloadIv02(id, datos.usuarioId, partidas, lineas);

      // IV-02 crea los lotes y los movimientos ENTRADA. Se llama ANTES de abrir la
      // transacción local para no mantener locks InnoDB sobre compras mientras IV-02
      // inserta en lotes (FK compra_id).
      await this.iv02.registrarEntradas(payload, `recepcion-compra-${id}`);

      return this.idempotencia.ejecutar<CompraDetalle>(llave, 'RECEPCION_COMPRA', datos, async (conn) => {
        const bloqueada = await this.repo.bloquear(conn, id);
        if (!bloqueada) throw noEncontrado('COMPRA_NO_ENCONTRADA', `No existe la compra ${id}.`);
        if (bloqueada.estado !== 'REGISTRADA') {
          throw conflicto('COMPRA_YA_RECIBIDA', `La compra ${id} ya no está en estado REGISTRADA.`);
        }
        return this.repo.actualizarRecepcion(conn, id, lineas, datos.usuarioId, estado);
      });
    });
  }
}
