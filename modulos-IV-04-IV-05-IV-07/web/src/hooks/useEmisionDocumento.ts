import { useEffect, useRef, useState } from 'react';
import type { DetalleDocumento } from '../types';
import type { Coleccion, Emision, Tipo } from '../utils/intentosEmision';
import { useSessionToken } from '../contexts/SessionContext';
import { useApi } from './useApi';
import { claveDeSesion, recuperarEmision, conservarEmision, eliminarEmision } from '../utils/intentosEmision';

// Administra la emisión de documentos y sus intentos pendientes.
export function useEmisionDocumento(
  coleccion: Coleccion,
  alRecuperar: (ventaId: number) => void,
  alEmitir: (coleccion: Coleccion, documento: DetalleDocumento) => void,
) {
  const api = useApi();
  const token = useSessionToken();
  const montado = useRef(false);
  const [claveSesion, setClaveSesion] = useState('');
  const [errorSesion, setErrorSesion] = useState('');
  const [recuperando, setRecuperando] = useState(true);
  const [modoEmision, setModoEmision] = useState(false);
  const [venta, setVenta] = useState('');
  const [pago, setPago] = useState('');
  const [tipo, setTipo] = useState<Tipo>('TICKET');
  const [pendiente, setPendiente] = useState<Emision | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const esFactura = coleccion === 'facturas';

  // Recupera la emisión pendiente antes de habilitar nuevas operaciones.
  useEffect(() => {
    montado.current = true;
    let vigente = true;

    async function recuperar() {
      try {
        const clave = await claveDeSesion(token);

        if (!vigente) {
          return;
        }

        const anterior = recuperarEmision(clave);
        setClaveSesion(clave);

        if (!anterior) {
          return;
        }

        setModoEmision(true);
        setPendiente(anterior);
        setVenta(String(anterior.body.ventaId));
        setPago(anterior.body.pagoId ? String(anterior.body.pagoId) : '');
        setTipo(anterior.body.tipo ?? 'TICKET');
        setError(
          'Se recuperó una emisión pendiente de confirmación. Consulta el historial o reintenta con la clave original.',
        );

        alRecuperar(anterior.body.ventaId);
      } catch {
        if (vigente) {
          setErrorSesion(
            'No se pudo abrir el registro de reintentos de esta pestaña. Revisa los permisos de almacenamiento del navegador.',
          );
        }
      } finally {
        if (vigente) {
          setRecuperando(false);
        }
      }
    }

    void recuperar();

    return () => {
      vigente = false;
      montado.current = false;
    };
  }, [token, alRecuperar]);

  function abrir() {
    if (recuperando || (!esFactura && !claveSesion)) {
      return;
    }

    setModoEmision(true);
    setError('');
    setAviso('');
  }

  function reiniciar() {
    setModoEmision(false);
    setPendiente(null);
    setError('');
    setAviso('');
  }

  function preparar() {
    if (recuperando || enviando || pendiente || (!esFactura && !claveSesion)) {
      return;
    }

    const body: Emision['body'] = { ventaId: Number(venta) };

    if (!esFactura) {
      body.tipo = tipo;

      if (pago) {
        body.pagoId = Number(pago);
      }
    }

    try {
      setPendiente({ coleccion, body, key: crypto.randomUUID() });
      setError('');
      setAviso('');
    } catch {
      setError('No se pudo preparar la emisión.');
    }
  }

  async function emitir() {
    if (!pendiente || enviando) {
      return;
    }

    setEnviando(true);
    setError('');

    try {
      const esComprobante = pendiente.coleccion === 'comprobantes';

      // Persiste el intento antes de enviar una solicitud de comprobante.
      if (esComprobante) {
        if (!claveSesion) {
          throw new Error('El registro de reintentos no está disponible.');
        }

        conservarEmision(claveSesion, pendiente);
      }

      const documento = await api<DetalleDocumento>(`/${pendiente.coleccion}`, {
        method: 'POST',
        body: pendiente.body,
        key: esComprobante ? pendiente.key : undefined,
      });

      if (!montado.current) {
        return;
      }

      if (esComprobante) {
        eliminarEmision(claveSesion);
      }

      alEmitir(pendiente.coleccion, documento);

      setPendiente(null);
      setModoEmision(false);
      setAviso(`Documento disponible con folio ${documento.folio}.`);
    } catch (fallo) {
      if (montado.current) {
        setError(
          fallo instanceof Error
            ? fallo.message
            : 'No se pudo confirmar la emisión.',
        );
      }
    } finally {
      if (montado.current) {
        setEnviando(false);
      }
    }
  }

  function volverAlFormulario() {
    if (pendiente?.coleccion === 'comprobantes' && error) {
      const confirmado = window.confirm(
        'La emisión pudo haberse registrado. ¿Ya consultaste el historial de esta venta y deseas descartar el reintento guardado?',
      );

      if (!confirmado) {
        return;
      }

      try {
        eliminarEmision(claveSesion);
      } catch {
        setError('No se pudo eliminar el intento pendiente.');
        return;
      }
    }

    setPendiente(null);
    setError('');
  }

  return {
    esFactura,
    claveSesion,
    errorSesion,
    recuperando,
    modoEmision,
    venta,
    pago,
    tipo,
    pendiente,
    enviando,
    error,
    aviso,
    setVenta,
    setPago,
    setTipo,
    abrir,
    reiniciar,
    preparar,
    emitir,
    volverAlFormulario,
  };
}