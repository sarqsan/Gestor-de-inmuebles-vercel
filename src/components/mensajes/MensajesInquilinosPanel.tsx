/**
 * Panel de comunicación directa propietario ↔ inquilino (colección `mensajes_portal`).
 * Reutiliza las reglas de Firestore existentes (ámbito por contrato) y ofrece
 * plantillas de aviso en 1 clic: retraso de pago, renovación/revisión de renta
 * (con explicación legal IRAV / RDL 29/2026) y seguimiento de avería.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Mail,
  Send,
  Wrench,
} from 'lucide-react';
import type {
  ContratoFormalizacion,
  Incidencia,
  MensajePortal,
  UsuarioApp,
} from '../../types';
import {
  enviarMensajePortal,
  marcarMensajeLeidoPorGestion,
  subscribeMensajesPortal,
} from '../../lib/suministrosFirestore';
import type { DataAccessScope } from '../../lib/firebase';
import { resumirAvisosContrato } from '../../utils/avisosInquilinoEngine';
import { mensajeDeErrorUsuario } from '../../feedback/mensajes';

interface Props {
  currentUser: UsuarioApp;
  contratos: ContratoFormalizacion[];
  incidencias: Incidencia[];
  onCambioNoLeidos?: (total: number) => void;
}

export const MensajesInquilinosPanel: React.FC<Props> = ({
  currentUser,
  contratos,
  incidencias,
  onCambioNoLeidos,
}) => {
  const [mensajes, setMensajes] = useState<MensajePortal[]>([]);
  const [contratoIdSel, setContratoIdSel] = useState<string>('');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');
  const finRef = useRef<HTMLDivElement>(null);

  const contratosActivos = useMemo(
    () =>
      contratos.filter(
        (c) =>
          c.estado !== 'CANCELADO' &&
          c.estado !== 'FINALIZADO' &&
          c.estado !== 'RESCINDIDO'
      ),
    [contratos]
  );

  const claveContratos = useMemo(
    () => contratos.map((c) => c.id).sort().join('|'),
    [contratos]
  );

  const scope = useMemo<DataAccessScope>(
    () => ({
      tipoPerfil: currentUser.tipoPerfil,
      propietarioId: currentUser.propietarioId,
      contratoIds: contratos.map((c) => c.id),
    }),
    [currentUser.tipoPerfil, currentUser.propietarioId, claveContratos]
  );

  useEffect(() => {
    if (contratos.length === 0) {
      setMensajes([]);
      return;
    }
    const unsub = subscribeMensajesPortal((items) => {
      setMensajes(Array.isArray(items) ? items : []);
    }, scope);
    return () => unsub();
  }, [claveContratos, currentUser.tipoPerfil, currentUser.propietarioId]);

  const totalNoLeidos = useMemo(
    () =>
      mensajes.filter(
        (m) => m.remitenteRol === 'INQUILINO' && m.leidoPorGestion !== true
      ).length,
    [mensajes]
  );

  useEffect(() => {
    onCambioNoLeidos?.(totalNoLeidos);
  }, [totalNoLeidos, onCambioNoLeidos]);

  const listaContratos = contratosActivos.length > 0 ? contratosActivos : contratos;
  const contratoActivo =
    listaContratos.find((c) => c.id === contratoIdSel) || listaContratos[0] || null;

  const avisosPorContrato = useMemo(() => {
    const mapa = new Map<string, ReturnType<typeof resumirAvisosContrato>>();
    for (const c of listaContratos) {
      mapa.set(c.id, resumirAvisosContrato(c));
    }
    return mapa;
  }, [listaContratos]);

  const hilo = useMemo(() => {
    if (!contratoActivo) return [];
    return mensajes
      .filter((m) => m.contratoId === contratoActivo.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }, [mensajes, contratoActivo]);

  // Marcar como leídos los mensajes del inquilino al abrir su conversación
  useEffect(() => {
    const pendientes = hilo.filter(
      (m) => m.remitenteRol === 'INQUILINO' && m.leidoPorGestion !== true
    );
    if (pendientes.length === 0) return;
    Promise.all(
      pendientes.map((m) => marcarMensajeLeidoPorGestion(m.id).catch(() => undefined))
    );
  }, [hilo.map((m) => m.id).join('|')]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [hilo.length, contratoActivo?.id]);

  const avisoActual = contratoActivo ? avisosPorContrato.get(contratoActivo.id) : undefined;
  const incidenciaAbierta = useMemo(() => {
    if (!contratoActivo) return null;
    return (
      incidencias.find(
        (i) =>
          (i.contratoId === contratoActivo.id || i.inmuebleId === contratoActivo.inmuebleId) &&
          i.estado !== 'RESUELTA' &&
          i.estado !== 'CERRADA'
      ) || null
    );
  }, [incidencias, contratoActivo]);

  const aplicarPlantillaPago = () => {
    if (!avisoActual) return;
    setTexto(avisoActual.pago.mensajePlantilla);
    setError('');
  };

  const aplicarPlantillaRenovacion = () => {
    if (!contratoActivo || !avisoActual) return;
    if (avisoActual.renovacion) {
      setTexto(avisoActual.renovacion.mensajePlantilla);
    } else {
      const primerNombre = (contratoActivo.candidatoNombre || 'inquilino/a').split(' ')[0];
      setTexto(
        `Hola ${primerNombre}, te informamos con antelación sobre la próxima revisión/renovación de tu contrato en ${contratoActivo.inmuebleDireccion}. Tu renta actual es de ${Number(contratoActivo.rentaMensual || 0).toFixed(2)} €/mes y, cuando se acerque la anualidad, te confirmaremos por aquí el porcentaje oficial aplicable (IRAV/IPC o límite legal vigente en España).`
      );
    }
    setError('');
  };

  const aplicarPlantillaIncidencia = () => {
    if (!contratoActivo || !incidenciaAbierta) return;
    const primerNombre = (contratoActivo.candidatoNombre || 'inquilino/a').split(' ')[0];
    setTexto(
      `Hola ${primerNombre}, sobre la incidencia «${incidenciaAbierta.titulo}» en ${contratoActivo.inmuebleDireccion} (estado actual: ${incidenciaAbierta.estado}): estamos revisándola para coordinar la solución lo antes posible. Te avisaremos por aquí en cuanto tengamos fecha confirmada.`
    );
    setError('');
  };

  const enviar = async () => {
    if (!contratoActivo) return;
    const limpio = texto.trim();
    if (!limpio || limpio.length > 4000) {
      setError('Escribe un mensaje válido (entre 1 y 4.000 caracteres).');
      return;
    }
    setEnviando(true);
    setError('');
    setExito('');
    try {
      await enviarMensajePortal({
        contratoId: contratoActivo.id,
        inmuebleId: contratoActivo.inmuebleId,
        remitenteUid: currentUser.authUid || currentUser.id,
        remitenteNombre: `${currentUser.nombre} (Propietario)`,
        remitenteRol: 'GESTION',
        texto: limpio,
      });
      setTexto('');
      setExito('Mensaje enviado al portal del inquilino.');
      setTimeout(() => setExito(''), 3000);
    } catch (e: unknown) {
      setError(mensajeDeErrorUsuario(e, 'No se pudo enviar el mensaje.'));
    } finally {
      setEnviando(false);
    }
  };

  if (listaContratos.length === 0) {
    return (
      <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl">
        <Mail className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-bold text-slate-700">Todavía no hay contratos para abrir chat</p>
        <p className="text-xs text-slate-500 mt-1">
          Cuando formalices un contrato de alquiler podrás enviar avisos de pago, renovación e incidencias directamente a tu inquilino dentro de la app.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Lista de conversaciones / contratos */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider px-1">
          Conversaciones ({listaContratos.length})
        </div>
        <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
          {listaContratos.map((c) => {
            const activo = contratoActivo?.id === c.id;
            const noLeidos = mensajes.filter(
              (m) =>
                m.contratoId === c.id &&
                m.remitenteRol === 'INQUILINO' &&
                m.leidoPorGestion !== true
            ).length;
            const aviso = avisosPorContrato.get(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setContratoIdSel(c.id)}
                className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                  activo
                    ? 'bg-blue-50 border-blue-400 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-blue-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {c.candidatoNombre || 'Inquilino'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{c.inmuebleDireccion}</p>
                  </div>
                  {noLeidos > 0 && (
                    <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                      {noLeidos}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {aviso?.pago.tipo === 'RETRASADO' && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                      Pago retrasado ({aviso.pago.diasRetraso}d)
                    </span>
                  )}
                  {aviso?.renovacion && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">
                      Renovación {aviso.renovacion.diasRestantes}d
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hilo activo + plantillas rápidas */}
      <div className="lg:col-span-2 flex flex-col bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
        {contratoActivo && (
          <>
            <div className="bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {contratoActivo.candidatoNombre || 'Inquilino'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {contratoActivo.inmuebleDireccion} · Renta {Number(contratoActivo.rentaMensual || 0).toFixed(2)} €/mes · Día límite {contratoActivo.diaLimitePagoMes || 5}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Chat interno en la app (0 €)
              </span>
            </div>

            {/* Avisos rápidos en 1 clic */}
            <div className="bg-white/70 border-b border-slate-200 px-4 py-2.5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Preparar aviso en 1 clic (podrás editarlo antes de enviar)
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={aplicarPlantillaPago}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                    avisoActual?.pago.tipo === 'RETRASADO'
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {avisoActual?.pago.tipo === 'RETRASADO' ? 'Avisar retraso pago' : 'Recordar pago'}
                </button>
                <button
                  type="button"
                  onClick={aplicarPlantillaRenovacion}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                    avisoActual?.renovacion
                      ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  Aviso renovación / IPC-IRAV
                </button>
                {incidenciaAbierta && (
                  <button
                    type="button"
                    onClick={aplicarPlantillaIncidencia}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200 flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Seguimiento avería
                  </button>
                )}
              </div>
            </div>

            {/* Mensajes */}
            <div className="flex-1 p-4 space-y-2.5 min-h-[220px] max-h-80 overflow-y-auto">
              {hilo.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-10">
                  Aún no hay mensajes con este inquilino. Usa un aviso rápido o escribe un mensaje abajo.
                </p>
              ) : (
                hilo.map((m) => {
                  const mio = m.remitenteRol === 'GESTION';
                  return (
                    <div key={m.id} className={`flex ${mio ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs ${
                          mio
                            ? 'bg-blue-600 text-white rounded-br-md'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                        }`}
                      >
                        {!mio && (
                          <p className="text-[10px] font-bold text-indigo-700 mb-0.5">
                            {m.remitenteNombre}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                        <p className={`mt-1 text-[10px] text-right ${mio ? 'text-blue-100' : 'text-slate-400'}`}>
                          {new Date(m.createdAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}{' '}
                          {new Date(m.createdAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={finRef} />
            </div>

            {/* Feedback + compositor */}
            <div className="bg-white border-t border-slate-200 p-3 space-y-2">
              {error && (
                <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl">
                  {error}
                </p>
              )}
              {exito && (
                <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {exito}
                </p>
              )}
              <div className="flex gap-2 items-end">
                <textarea
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  rows={2}
                  maxLength={4000}
                  placeholder="Escribe un mensaje o pulsa un aviso rápido arriba…"
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500 outline-none resize-none"
                />
                <button
                  type="button"
                  onClick={enviar}
                  disabled={enviando || texto.trim().length === 0}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  Enviar
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
