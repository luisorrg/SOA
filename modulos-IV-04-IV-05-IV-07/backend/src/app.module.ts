import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { VentasModule } from './ventas/ventas.module';
import { ComprasModule } from './compras/compras.module';
import { FacturacionModule } from './facturacion/facturacion.module';
import { PortalController } from './portal';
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

// Integra los módulos funcionales y el portal de la API.
@Module({
  imports: [SharedModule, VentasModule, FacturacionModule, ComprasModule],
  controllers: [PortalController],
})
export class AppModule {}