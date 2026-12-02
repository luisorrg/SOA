import { PageTitle } from '../components/PageTitle';
import { ServiceStatus } from '../components/ServiceStatus';

// Presenta la pantalla principal del sistema.
export function Home() {
  return (
    <section className="home-overview">
      <PageTitle
        title="Centro de operaciones"
        description="Gestiona las ventas, los pagos, la facturación interna y las compras de tu cocina."
      />

      <ServiceStatus />
    </section>
  );
}