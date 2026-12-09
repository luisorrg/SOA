import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Decorador para restringir un endpoint o controlador a uno o más roles.
 * Ejemplo: @Roles('ADMIN', 'CAJERO')
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
