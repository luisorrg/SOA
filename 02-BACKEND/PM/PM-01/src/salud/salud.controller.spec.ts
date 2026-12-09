import { ServiceUnavailableException } from '@nestjs/common';
import { SaludController } from './salud.controller.js';

describe('SaludController', () => {
  it('responde ok cuando MySQL contesta', async () => {
    const db = { query: vi.fn().mockResolvedValue([[{ 1: 1 }]]) };
    const controller = new SaludController(db as never);
    await expect(controller.revisar()).resolves.toMatchObject({ estado: 'ok', baseDeDatos: 'ok' });
    expect(db.query).toHaveBeenCalledWith('SELECT 1');
  });

  it('responde 503 cuando MySQL no está disponible', async () => {
    const db = { query: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) };
    const controller = new SaludController(db as never);
    await expect(controller.revisar()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
