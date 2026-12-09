import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { FacturacionModule } from './facturacion/facturacion.module';
import { Database } from './shared/database';
import { CONFIG, configuration } from './shared/config';
import { AuthGuard, IdentityProvider } from './shared/auth';

// Registra los servicios compartidos y el control de acceso global.
@Global()
@Module({
  providers: [
    { provide: CONFIG, useFactory: configuration },
    Database,
    IdentityProvider,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [CONFIG, Database],
})
class SharedModule {}

@Module({
  imports: [SharedModule, FacturacionModule],
})
export class AppModule {}
