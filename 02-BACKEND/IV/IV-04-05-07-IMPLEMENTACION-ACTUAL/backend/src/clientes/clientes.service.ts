import { BadRequestException, ConflictException, Injectable, Optional } from '@nestjs/common';
import type { PoolConnection } from 'mysql2/promise';
import { Database } from '../shared/database';
import { EsquemaFiscal } from '../shared/esquema-fiscal';
import { admite, REGIMENES_FISCALES, RFC_EXTRANJERO, RFC_PUBLICO_GENERAL, USOS_CFDI } from './catalogos-fiscales';
import type { ActualizarClienteDto, Cliente, CrearClienteDto, FiltroClientesDto, ListaClientes } from './clientes.dto';
import * as repositorio from './clientes.repository';

type DatosFiscales = Pick<Cliente, 'rfc' | 'regimenFiscal' | 'usoCfdi'>;

// Revisa que el régimen y el uso del CFDI correspondan al tipo de persona del RFC.
export function validarCoherenciaFiscal(datos: DatosFiscales): void {
  const { rfc, regimenFiscal, usoCfdi } = datos;

  if (!rfc) {
    if (regimenFiscal || usoCfdi) {
      throw new BadRequestException('Captura el RFC para registrar el régimen fiscal o el uso del CFDI.');
    }

    return;
  }

  if (rfc === RFC_PUBLICO_GENERAL || rfc === RFC_EXTRANJERO) {
    return;
  }

  if (regimenFiscal && !admite(REGIMENES_FISCALES, regimenFiscal, rfc)) {
    throw new BadRequestException(
      `El régimen ${regimenFiscal} no aplica a una persona ${rfc.length === 12 ? 'moral' : 'física'} (RFC de ${rfc.length} caracteres).`,
    );
  }

  if (usoCfdi && !admite(USOS_CFDI, usoCfdi, rfc)) {
    throw new BadRequestException(`El uso del CFDI ${usoCfdi} no aplica a una persona moral.`);
  }
}

@Injectable()
export class ClientesService {
  constructor(
    private readonly db: Database,
    @Optional() private readonly esquema?: EsquemaFiscal,
  ) {}

  async listar(filtro: FiltroClientesDto): Promise<ListaClientes> {
    await this.esquema?.asegurar();
    return this.db.read((cn) => repositorio.listarClientes(cn, filtro));
  }

  async detalle(id: number): Promise<Cliente> {
    await this.esquema?.asegurar();
    return this.db.read((cn) => repositorio.obtenerCliente(cn, id));
  }

  async crear(datos: CrearClienteDto): Promise<Cliente> {
    await this.esquema?.asegurar();
    validarCoherenciaFiscal({ rfc: datos.rfc ?? null, regimenFiscal: datos.regimenFiscal ?? null, usoCfdi: datos.usoCfdi ?? null });

    return this.db.transaction(async (cn) => {
      await this.rfcDisponible(cn, datos.rfc);
      const id = await repositorio.insertarCliente(cn, datos);
      return repositorio.obtenerCliente(cn, id);
    });
  }

  async actualizar(id: number, cambios: ActualizarClienteDto): Promise<Cliente> {
    await this.esquema?.asegurar();

    return this.db.transaction(async (cn) => {
      const actual = await repositorio.obtenerCliente(cn, id, true);
      const resultante = {
        rfc: cambios.rfc === undefined ? actual.rfc : cambios.rfc,
        regimenFiscal: cambios.regimenFiscal === undefined ? actual.regimenFiscal : cambios.regimenFiscal,
        usoCfdi: cambios.usoCfdi === undefined ? actual.usoCfdi : cambios.usoCfdi,
      };

      validarCoherenciaFiscal(resultante);

      // Al reactivar o cambiar el RFC se vuelve a comprobar que no esté duplicado.
      if (cambios.rfc !== undefined || cambios.activo === true) {
        await this.rfcDisponible(cn, resultante.rfc, id);
      }

      await repositorio.actualizarCliente(cn, id, cambios);
      return repositorio.obtenerCliente(cn, id);
    });
  }

  private async rfcDisponible(cn: PoolConnection, rfc: string | null | undefined, excepto?: number): Promise<void> {
    if (!rfc) {
      return;
    }

    const duplicado = await repositorio.clienteConRfc(cn, rfc, excepto);

    if (duplicado) {
      throw new ConflictException(`El RFC ${rfc} ya está registrado para el cliente "${duplicado.nombre}".`);
    }
  }
}
