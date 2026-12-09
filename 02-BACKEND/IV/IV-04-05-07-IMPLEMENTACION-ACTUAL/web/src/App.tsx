import { MainLayout } from './layouts/MainLayout';
import { SessionDialog } from './components/SessionDialog';
import { PageTitle } from './components/PageTitle';
import { useNavigation } from './hooks/useNavigation';
import { useSession } from './hooks/useSession';
import { SessionProvider } from './contexts/SessionContext';

// Coordina la navegación, la sesión y la presentación de los módulos.
export function App() {
  const { page, mainRef } = useNavigation();
  const { token, dialogRef, openSession, connectSession, disconnectSession } = useSession();

  const Page = page.view;
  const connected = Boolean(token);

  // Controla el acceso visual; la autorización real se realiza en el backend.
  const requiresSession = page.id !== 'inicio' && !connected;

  return (
    <SessionProvider token={token}>
      <MainLayout
        mainRef={mainRef}
        activePage={page.id}
        connected={connected}
        onOpenSession={openSession}
      >
        {requiresSession ? (
          <>
            <PageTitle title={page.name} />

            <section className="panel">
              <h2>Acceso al módulo</h2>
              <p>Conecta tu sesión para consultar los registros de esta cocina.</p>

              <button type="button" className="button" onClick={openSession}>
                Introducir token
              </button>
            </section>
          </>
        ) : (
          <Page key={token} />
        )}
      </MainLayout>

      <SessionDialog
        dialogRef={dialogRef}
        connected={connected}
        onConnect={connectSession}
        onDisconnect={disconnectSession}
      />
    </SessionProvider>
  );
}