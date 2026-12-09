import { Injectable } from '@nestjs/common';
import { IdempotenciaService } from '../comun/idempotencia.service.js';
import type { ResultadoIdempotente } from '../comun/idempotencia.js';
import { noEncontrado } from '../comun/errores.js';
import type { Proveedor } from './proveedores.repositorio.js';
import { ProveedoresRepositorio } from './proveedores.repositorio.js';
import type { CambiosProveedor, FiltrosProveedores, NuevoProveedor } from './proveedores.validacion.js';

@Injectable()
export class ProveedoresService {
  constructor(
    private readonly repo: ProveedoresRepositorio,
    private readonly idempotencia: IdempotenciaService,
  ) {}

  crear(llave: string, datos: NuevoProveedor): Promise<ResultadoIdempotente<Proveedor>> {
    return this.idempotencia.ejecutar(llave, 'CREAR_PROVEEDOR', datos, (conn) => this.repo.crear(conn, datos));
  }

  async listar(filtros: FiltrosProveedores): Promise<{
    datos: Proveedor[];
    pagina: number;
    limite: number;
    total: number;
  }> {
    const { datos, total } = await this.repo.listar(filtros);
    return { datos, pagina: filtros.pagina, limite: filtros.limite, total };
  }

  async obtener(id: number): Promise<Proveedor> {
    const proveedor = await this.repo.obtener(id);
    if (!proveedor) throw noEncontrado('PROVEEDOR_NO_ENCONTRADO', `No existe el proveedor ${id}.`);
    return proveedor;
  }

  async editar(id: number, cambios: CambiosProveedor): Promise<Proveedor> {
    const proveedor = await this.repo.actualizar(id, cambios);
    if (!proveedor) throw noEncontrado('PROVEEDOR_NO_ENCONTRADO', `No existe el proveedor ${id}.`);
    return proveedor;
  }

  async cambiarEstado(id: number, activo: boolean): Promise<Proveedor> {
    const proveedor = await this.repo.cambiarActivo(id, activo);
    if (!proveedor) throw noEncontrado('PROVEEDOR_NO_ENCONTRADO', `No existe el proveedor ${id}.`);
    return proveedor;
  }
}
