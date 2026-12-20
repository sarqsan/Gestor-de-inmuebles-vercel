import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Receipt,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CobroPeriodo,
  ContratoFormalizacion,
  Inmueble,
  UsuarioApp,
} from '../../types';
import { auth } from '../../lib/firebase';
import { formatEuro } from '../../utils/formatters';
import { useDialogoAccesible } from '../../accesibilidad/dialogo';

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  inmuebles: Inmueble[];
  contratos: ContratoFormalizacion[];
  currentUser?: UsuarioApp | null;
  onGuardarContrato: (contrato: ContratoFormalizacion) => Promise<void> | void;
  onExito?: (mensaje: string) => void;
}

interface ResultadoVerificacion {
  esJustificanteValido: boolean;
  importe: number | null;
  fechaPago: string | null;
  periodoMesAnio: string | null;
  ordenante: string | null;
  concepto: string | null;
  referenciaBancaria: string | null;
  metodoPago: 'transferencia' | 'bizum' | 'efectivo' | 'otro';
  coincideImporte: boolean | null;
  resumen: string;
}

function leerBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export const VerificarJustificanteModal: React.FC<Props> = ({
  abierto,
  onCerrar,
  inmuebles,
  contratos,
  currentUser,
  onGuardarContrato,
  onExito,
}) => {
  const dialogo = useDialogoAccesible({ abierto, onCerrar }, 'Comprobar justificante de pago');
  const inputRef = useRef<HTMLInputElement>(null);

  const contratosActivos = useMemo(
    () =>
      contratos.filter(
        (c) =>
          c.esVigente !== false &&
          c.estado !== 'CANCELADO' &&
          c.estado !== 'FINALIZADO' &&
          c.estado !== 'RESCINDIDO'
      ),
    [contratos]
  );

  const [contratoId, setContratoId] = useState<string>(
    contratosActivos[0]?.id || contratos[0]?.id || ''
  );
  const [periodo, setPeriodo] = useState<string>(new Date().toISOString().slice(0, 7));
  const [archivoNombre, setArchivoNombre] = useState('');
  const [analizando, setAnalizando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<ResultadoVerificacion | null>(null);
  const [importeManual, setImporteManual] = useState('');
  const [fechaManual, setFechaManual] = useState(new Date().toISOString().slice(0, 10));

  if (!abierto) return null;

  const contrato = contratos.find((c) => c.id === contratoId) || contratosActivos[0] || contratos[0];
  const inmueble = contrato ? inmuebles.find((i) => i.id === contrato.inmuebleId) : undefined;

  const analizarArchivo = async (file: File | null) => {
    if (!file) return;
    setError('');
    setResultado(null);
    setArchivoNombre(file.name);
    setAnalizando(true);

    try {
      const fileBase64 = await leerBase64(file);
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/verificar-justificante-pago', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fileBase64,
          mimeType: file.type,
          fileName: file.name,
          rentaEsperada: contrato?.rentaMensual,
          inquilinoNombre: contrato?.candidatoNombre,
          direccionInmueble: inmueble?.direccion || contrato?.inmuebleDireccion,
          periodoSugerido: periodo,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || 'No se pudo verificar el justificante.');
      }
      const d = json.datos as ResultadoVerificacion;
      setResultado(d);
      if (d.importe !== null) setImporteManual(String(d.importe));
      else if (contrato?.rentaMensual) setImporteManual(String(contrato.rentaMensual));
      if (d.fechaPago) setFechaManual(d.fechaPago);
      if (d.periodoMesAnio) setPeriodo(d.periodoMesAnio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al analizar el justificante.');
    } finally {
      setAnalizando(false);
    }
  };

  const registrarEnIngresos = async () => {
    if (!contrato) {
      setError('Selecciona una vivienda con contrato.');
      return;
    }
    const importeNum = Number(importeManual);
    if (!Number.isFinite(importeNum) || importeNum <= 0) {
      setError('Introduce un importe válido antes de registrar el ingreso.');
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(periodo)) {
      setError('Selecciona un periodo válido (YYYY-MM).');
      return;
    }

    setGuardando(true);
    setError('');
    try {
      const [anioStr, mesStr] = periodo.split('-');
      const anio = Number(anioStr);
      const mes = Number(mesStr);
      const ahora = new Date().toISOString();
      const existingList = Array.isArray(contrato.registroCobros) ? [...contrato.registroCobros] : [];
      const idx = existingList.findIndex((c) => c.periodoMesAnio === periodo);

      const metaAnalisis = {
        importeExtraido: resultado?.importe ?? undefined,
        fechaExtraida: resultado?.fechaPago ?? undefined,
        concepto: resultado?.concepto ?? undefined,
        ordenante: resultado?.ordenante ?? undefined,
        referenciaBancaria: resultado?.referenciaBancaria ?? undefined,
        coincideImporte: resultado?.coincideImporte ?? undefined,
        esJustificanteValido: resultado?.esJustificanteValido ?? true,
        resumen: resultado?.resumen,
        analizadoEn: ahora,
        archivoNombre: archivoNombre || undefined,
      };

      const traza = {
        id: `hist_just_${Date.now()}`,
        fecha: ahora,
        usuarioId: currentUser?.id,
        usuarioNombre: currentUser?.nombre || 'Propietario',
        accion: 'Pago recibido con justificante (pendiente de corroborar con banco)',
        detalles: `${formatEuro(importeNum)} · Archivo: ${archivoNombre || 'captura'}${resultado?.ordenante ? ` · Ordenante: ${resultado.ordenante}` : ''}`,
        estadoNuevo: 'RECIBIDO' as const,
        importeNuevo: importeNum,
      };

      if (idx >= 0) {
        const prev = existingList[idx];
        existingList[idx] = {
          ...prev,
          importeRecibido: importeNum,
          fechaPago: fechaManual,
          estado: 'RECIBIDO',
          metodoPago: resultado?.metodoPago || 'transferencia',
          referenciaBancaria: resultado?.referenciaBancaria || prev.referenciaBancaria,
          pendienteCorroborarBanco: true,
          justificanteAutoAnalizado: metaAnalisis,
          observaciones: 'Pago comunicado con justificante · Falta corroborarlo con el banco.',
          ultimaModificacion: ahora,
          historialCambios: [...(prev.historialCambios || []), traza],
        };
      } else {
        const nuevoCobro: CobroPeriodo = {
          id: `cobro_${contrato.id}_${anio}_${String(mes).padStart(2, '0')}`,
          inmuebleId: contrato.inmuebleId,
          contratoId: contrato.id,
          inquilinoId: contrato.candidatoId,
          propietarioId: contrato.propietarioId || '',
          inmuebleDireccion: inmueble?.direccion || contrato.inmuebleDireccion,
          inmuebleCiudad: inmueble?.ciudad || contrato.inmuebleCiudad,
          inquilinoNombre: contrato.candidatoNombre,
          inquilinoDni: contrato.candidatoDni,
          mes,
          anio,
          periodoMesAnio: periodo,
          nombreMes: `${MESES_ES[mes - 1]} ${anio}`,
          importePrevisto: contrato.rentaMensual,
          importeRecibido: importeNum,
          fechaVencimiento: `${periodo}-05`,
          fechaPago: fechaManual,
          estado: 'RECIBIDO',
          metodoPago: resultado?.metodoPago || 'transferencia',
          referenciaBancaria: resultado?.referenciaBancaria || undefined,
          pendienteCorroborarBanco: true,
          justificanteAutoAnalizado: metaAnalisis,
          observaciones: 'Pago comunicado con justificante · Falta corroborarlo con el banco.',
          registradoPor: currentUser?.nombre,
          registradoPorId: currentUser?.id,
          fechaRegistro: ahora,
          ultimaModificacion: ahora,
          historialCambios: [traza],
        };
        existingList.push(nuevoCobro);
      }

      await onGuardarContrato({
        ...contrato,
        registroCobros: existingList.sort((a, b) => a.periodoMesAnio.localeCompare(b.periodoMesAnio)),
        fechaActualizacion: ahora,
      });

      onExito?.(
        `Pago de ${formatEuro(importeNum)} registrado en ${inmueble?.direccion || contrato.inmuebleNombre} (${periodo}). Pendiente de corroborar con el banco.`
      );
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el ingreso.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div
        ref={dialogo.refDialogo}
        {...dialogo.propsDialogo}
        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200 dark:border-slate-700 max-w-lg w-full shadow-2xl overflow-hidden my-auto"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold">Comprobar justificante de pago</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Lee la captura/PDF y lo registra en ingresos con aviso «Pendiente de corroborar con banco».
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Vivienda / Contrato</span>
              <select
                value={contrato?.id || ''}
                onChange={(e) => setContratoId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {contratos.map((c) => {
                  const i = inmuebles.find((x) => x.id === c.inmuebleId);
                  return (
                    <option key={c.id} value={c.id}>
                      {i?.direccion || c.inmuebleNombre} — {c.candidatoNombre} ({formatEuro(c.rentaMensual)})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Mes del alquiler</span>
              <input
                type="month"
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Fecha del ingreso</span>
              <input
                type="date"
                value={fechaManual}
                onChange={(e) => setFechaManual(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>
          </div>

          {/* Zona de carga */}
          <input
            ref={inputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => analizarArchivo(e.target.files?.[0] || null)}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={analizando}
            className="w-full p-5 rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors flex flex-col items-center gap-2 cursor-pointer"
          >
            {analizando ? (
              <>
                <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                  Comprobando justificante…
                </span>
              </>
            ) : (
              <>
                <FileUp className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {archivoNombre || 'Sube la captura o PDF del ingreso / Bizum'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Lectura automática de importe, fecha, ordenante y referencia
                </span>
              </>
            )}
          </button>

          {resultado && (
            <div
              className={`p-3.5 rounded-xl border space-y-2 ${
                resultado.esJustificanteValido
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
              }`}
            >
              <div className="flex items-start gap-2">
                {resultado.esJustificanteValido ? (
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <p className="text-xs font-medium">{resultado.resumen}</p>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] pt-1">
                {resultado.ordenante && (
                  <p>Ordenante: <strong>{resultado.ordenante}</strong></p>
                )}
                {resultado.metodoPago && (
                  <p>Método: <strong className="capitalize">{resultado.metodoPago}</strong></p>
                )}
                {resultado.referenciaBancaria && (
                  <p className="col-span-2 truncate">Ref.: <strong>{resultado.referenciaBancaria}</strong></p>
                )}
                {resultado.concepto && (
                  <p className="col-span-2 truncate">Concepto: <strong>{resultado.concepto}</strong></p>
                )}
              </div>
              <label className="block space-y-1 pt-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Importe a registrar (€)</span>
                <input
                  type="number"
                  step="0.01"
                  value={importeManual}
                  onChange={(e) => setImporteManual(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums font-bold"
                />
              </label>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                Se guardará directamente en los ingresos de esta vivienda con aviso «Pendiente de corroborar con banco» y se enviará una notificación a la campanita.
              </p>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onCerrar}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!resultado || guardando || analizando}
            onClick={registrarEnIngresos}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{guardando ? 'Registrando…' : 'Registrar en ingresos (pendiente banco)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
