/**
 * Panel de retención y limpieza de candidatos no seleccionados (RGPD · Fase 2).
 *
 * Permite a propietarios y administradores revisar los expedientes no
 * seleccionados que superaron el plazo de conservación (90, 180 o 365 días),
 * protegiendo siempre los candidatos vinculados a un contrato activo o histórico.
 */
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  Candidato,
  ContratoFormalizacion,
  InvitacionVisita,
  SolicitudAlquiler,
  SolicitudDocumentacion,
  SolicitudSeguroImpago,
} from '../../types';
import {
  DIAS_RETENCION_CANDIDATOS_DEFECTO,
  OPCIONES_DIAS_RETENCION_CANDIDATOS,
  clasificarCandidatosParaLimpieza,
  encontrarRelacionesCandidato,
  type RelacionesCandidato,
} from '../../privacidad/retencionRGPD';

interface Props {
  candidatos: Candidato[];
  contratos: ContratoFormalizacion[];
  solicitudes?: SolicitudAlquiler[];
  solicitudesDoc?: SolicitudDocumentacion[];
  invitaciones?: InvitacionVisita[];
  solicitudesSeguro?: SolicitudSeguroImpago[];
  onPurgarCandidato: (candidateId: string, relaciones: RelacionesCandidato) => Promise<void> | void;
}

export const RetencionCandidatosPanel: React.FC<Props> = ({
  candidatos,
  contratos,
  solicitudes = [],
  solicitudesDoc = [],
  invitaciones = [],
  solicitudesSeguro = [],
  onPurgarCandidato,
}) => {
  const [diasRetencion, setDiasRetencion] = useState<number>(DIAS_RETENCION_CANDIDATOS_DEFECTO);
  const [confirmarTodos, setConfirmarTodos] = useState(false);
  const [confirmarUnoId, setConfirmarUnoId] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [resultadoMsg, setResultadoMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const clasificacion = useMemo(
    () => clasificarCandidatosParaLimpieza(candidatos, contratos, diasRetencion),
    [candidatos, contratos, diasRetencion]
  );

  const limpiarUno = async (candidato: Candidato) => {
    setProcesando(true);
    setErrorMsg('');
    setResultadoMsg('');
    try {
      const relaciones = encontrarRelacionesCandidato(
        candidato,
        solicitudes,
        solicitudesDoc,
        invitaciones,
        solicitudesSeguro
      );
      await onPurgarCandidato(candidato.id, relaciones);
      setConfirmarUnoId(null);
      setResultadoMsg(`Expediente eliminado definitivamente (${candidato.nombre}).`);
    } catch {
      setErrorMsg('No se pudo eliminar el expediente. Revisa tu conexión y tus permisos.');
    } finally {
      setProcesando(false);
    }
  };

  const limpiarTodosVencidos = async () => {
    if (clasificacion.vencidos.length === 0) return;
    setProcesando(true);
    setErrorMsg('');
    setResultadoMsg('');
    let eliminados = 0;
    try {
      for (const item of clasificacion.vencidos) {
        const relaciones = encontrarRelacionesCandidato(
          item.candidato,
          solicitudes,
          solicitudesDoc,
          invitaciones,
          solicitudesSeguro
        );
        await onPurgarCandidato(item.candidato.id, relaciones);
        eliminados += 1;
      }
      setConfirmarTodos(false);
      setResultadoMsg(
        `Limpieza completada: ${eliminados} ${eliminados === 1 ? 'expediente eliminado' : 'expedientes eliminados'} definitivamente.`
      );
    } catch {
      setErrorMsg(
        `Se eliminaron ${eliminados} expedientes, pero ocurrió un error al completar el resto.`
      );
    } finally {
      setProcesando(false);
    }
  };

  return (
    <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Conservación y limpieza de candidatos
            </h3>
            <p className="text-xs text-slate-500">
              Elimina expedientes no seleccionados que hayan superado el plazo recomendado.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="plazo-retencion-candidatos" className="text-xs font-semibold text-slate-600 shrink-0">
            Plazo:
          </label>
          <select
            id="plazo-retencion-candidatos"
            value={diasRetencion}
            onChange={(e) => {
              setDiasRetencion(Number(e.target.value));
              setConfirmarTodos(false);
              setConfirmarUnoId(null);
            }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            {OPCIONES_DIAS_RETENCION_CANDIDATOS.map((dias) => (
              <option key={dias} value={dias}>
                {dias === 90 && '90 días (3 meses)'}
                {dias === 180 && '180 días (6 meses · rec.)'}
                {dias === 365 && '365 días (12 meses)'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Resumen numérico */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div
          className={`p-3 rounded-xl border ${
            clasificacion.vencidos.length > 0
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <p className="text-[11px] font-semibold opacity-80">Listos para limpiar</p>
          <p className="text-xl font-black mt-0.5">{clasificacion.vencidos.length}</p>
        </div>
        <div className="p-3 rounded-xl border bg-slate-50 border-slate-200 text-slate-800">
          <p className="text-[11px] font-semibold text-slate-500">Dentro del plazo</p>
          <p className="text-xl font-black mt-0.5">{clasificacion.enPlazo.length}</p>
        </div>
        <div className="p-3 rounded-xl border bg-blue-50 border-blue-200 text-blue-900">
          <p className="text-[11px] font-semibold text-blue-700 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Protegidos por contrato
          </p>
          <p className="text-xl font-black mt-0.5">{clasificacion.protegidosPorContrato.length}</p>
        </div>
      </div>

      {resultadoMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{resultadoMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {clasificacion.vencidos.length === 0 ? (
        <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            No hay candidatos no seleccionados que superen los {diasRetencion} días. Todo está al día.
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {clasificacion.vencidos.map(({ candidato, diasTranscurridos, fechaReferencia }) => {
              const rel = encontrarRelacionesCandidato(
                candidato,
                solicitudes,
                solicitudesDoc,
                invitaciones,
                solicitudesSeguro
              );
              const totalRel =
                rel.solicitudesIds.length +
                rel.solicitudesDocIds.length +
                rel.invitacionesIds.length +
                rel.solicitudesSeguroIds.length;
              const confirmando = confirmarUnoId === candidato.id;

              return (
                <div
                  key={candidato.id}
                  className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{candidato.nombre}</p>
                    <p className="text-[11px] text-slate-500">
                      {candidato.inmuebleNombre || 'Vivienda'} · Alta: {fechaReferencia || '—'} ({diasTranscurridos} días)
                      {totalRel > 0 ? ` · ${totalRel} ${totalRel === 1 ? 'registro asociado' : 'registros asociados'}` : ''}
                    </p>
                  </div>

                  {confirmando ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={procesando}
                        onClick={() => setConfirmarUnoId(null)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={procesando}
                        onClick={() => limpiarUno(candidato)}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {procesando && <Loader2 className="w-3 h-3 animate-spin" />}
                        Confirmar borrado
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={procesando}
                      onClick={() => {
                        setConfirmarTodos(false);
                        setConfirmarUnoId(candidato.id);
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {confirmarTodos ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
              <p className="text-rose-900 font-medium">
                <strong>Acción definitiva:</strong> se borrarán{' '}
                {clasificacion.vencidos.length}{' '}
                {clasificacion.vencidos.length === 1 ? 'candidato' : 'candidatos'} no
                seleccionados junto con sus solicitudes, documentos, visitas y estudios asociados.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={procesando}
                  onClick={() => setConfirmarTodos(false)}
                  className="px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={procesando}
                  onClick={limpiarTodosVencidos}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {procesando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Sí, limpiar todos ({clasificacion.vencidos.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={procesando}
                onClick={() => {
                  setConfirmarUnoId(null);
                  setConfirmarTodos(true);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                Limpiar todos los vencidos ({clasificacion.vencidos.length})
              </button>
            </div>
          )}
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        Los candidatos vinculados a un contrato nunca se incluyen en la limpieza para cumplir con los plazos legales de conservación (4–6 años).
      </p>
    </section>
  );
};
