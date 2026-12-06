
import { apiRequest, API_IV1 } from './api';

export type Ingrediente = {
  id?: number;
  nombre: string;
  unidadBase: string;
  controlaCaducidad: boolean;
  existenciaMinima: number;
};

export type Existencia = {
  id?: number;
  ingrediente?: string;
  nombre?: string;
  unidad?: string;
  unidadBase?: string;
  utilizable?: number;
  existencia?: number;
  porVencer?: number;
  vencido?: number;
  existenciaMinima?: number;
  bajoMinimo?: boolean;
};

type ApiList<T> = T[] | {
  datos?: T[];
};

function normalizeList<T>(response: ApiList<T>): T[] {
  if (Array.isArray(response)) {
    return response;
  }

  return response.datos ?? [];
}

// Consultar existencias del almacén
export async function obtenerExistencias(): Promise<Existencia[]> {
  const response = await apiRequest<ApiList<Existencia>>(
    API_IV1,
    '/api/existencias'
  );

  return normalizeList(response);
}

// Consultar catálogo de ingredientes
export async function obtenerIngredientes(): Promise<Ingrediente[]> {
  const response = await apiRequest<ApiList<Ingrediente>>(
    API_IV1,
    '/api/ingredientes'
  );

  return normalizeList(response);
}

// Registrar un ingrediente nuevo
export async function registrarIngrediente(
  ingrediente: Ingrediente
): Promise<unknown> {
  return apiRequest(
    API_IV1,
    '/api/ingredientes',
    {
      method: 'POST',
      body: JSON.stringify({
        ...ingrediente,
        existenciaMinima: Number(ingrediente.existenciaMinima),
      }),
    }
  );
}
