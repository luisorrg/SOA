import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  parsearCrearProveedor,
  parsearEditarProveedor,
  parsearEstadoProveedor,
  parsearFiltrosProveedores,
} from './proveedores.validacion.js';

describe('validación de proveedores', () => {
  it('normaliza el nombre y deja teléfono/dirección en null', () => {
    expect(parsearCrearProveedor({ nombre: '  Abarrotes La Esquina  ' })).toEqual({
      nombre: 'Abarrotes La Esquina',
      telefono: null,
      direccion: null,
    });
  });

  it('rechaza un nombre vacío', () => {
    expect(() => parsearCrearProveedor({ nombre: '   ' })).toThrow(HttpException);
  });

  it('exige al menos un campo al editar', () => {
    expect(() => parsearEditarProveedor({})).toThrow(HttpException);
  });

  it('permite limpiar teléfono y dirección con null', () => {
    expect(parsearEditarProveedor({ telefono: null, direccion: null })).toEqual({
      telefono: null,
      direccion: null,
    });
  });

  it('parsea el estado activo/inactivo', () => {
    expect(parsearEstadoProveedor({ activo: false })).toBe(false);
    expect(parsearEstadoProveedor({ activo: 'true' })).toBe(true);
    expect(() => parsearEstadoProveedor({})).toThrow(HttpException);
  });

  it('parsea filtros con paginación y búsqueda', () => {
    expect(parsearFiltrosProveedores({ activo: 'true', pagina: '2', limite: '10', q: ' aba ' })).toMatchObject({
      activo: true,
      q: 'aba',
      pagina: 2,
      limite: 10,
      desplazamiento: 10,
    });
  });
});
