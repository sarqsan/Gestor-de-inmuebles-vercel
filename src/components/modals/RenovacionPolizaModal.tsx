import React, { useMemo, useState } from 'react';
import { cabecerasIA } from '../../lib/clienteIA';
import {
  ComparacionPoliza,
  EstadoRenovacionPoliza,
  Inmueble,
  PolizaSeguro,
  UsuarioApp,
} from '../../types';
import {
  ESTADO_RENOVACION_LABELS,
  calcularDiasRestantes,
  crearHistorialPolizaItem,
} from '../../utils/segurosEngine';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Euro,
  Loader2,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { mensajeDeErrorUsuario } from '../../feedback/mensajes';
import { useDialogoAccesible } from '../../accesibilidad/dialogo';

interface AlternativaEconomica {
  aseguradoraReferencia: string;
  enfoque: string;
  ahorroEstimadoRango: string;
  coberturasClave: string[];
  posiblesRecortesARevisar: string;
}

interface AlternativaCompleta {
  aseguradoraReferencia: string;
  enfoque: string;
  costeOrientativoRango: string;
  mejorasClave: string[];
  idealSi: string;
}

interface ResultadoComparativaIA {
  origenRespuesta: 'PROVEEDOR';
  modeloUtilizado: string;
  diferenciaEuros?: number;
  variacionPorcentual?: number;
  valoracionSubida: 'SUBIDA_ALTA' | 'SUBIDA_MODERADA' | 'EN_LINEA' | 'BAJADA';
  resumenAnalisis: string;
  alternativasEconomicas: AlternativaEconomica[];
  alternativasCompletas: AlternativaCompleta[];
  puntosNegociacion: string[];
  avisoOrientativo: string;
}

interface RenovacionPolizaModalProps {
  isOpen: boolean;
  onClose: () => void;
  poliza: PolizaSeguro;
  inmueble?: Inmueble;
  currentUser?: UsuarioApp;
  onSave: (polizaActualizada: PolizaSeguro) => Promise<void>;
}

export const RenovacionPolizaModal: React.FC<RenovacionPolizaModalProps> = ({
  isOpen,
  onClose,
  poliza,
  inmueble,
  currentUser,
  onSave,
}) => {
  const primaInicialPropuesta =
    poliza.datosExtraidosRenovacion?.primaAnual ??
    poliza.comparacionUltima?.primaNueva ??
    poliza.primaAnual;

  const [estadoRenovacion, setEstadoRenovacion] = useState<EstadoRenovacionPoliza>(
    poliza.estadoRenovacion === 'VIGENTE' ? 'RENOVACION_RECIBIDA' : poliza.estadoRenovacion || 'PENDIENTE_RENOVACION'
  );
  const [primaRenovacionInput, setPrimaRenovacionInput] = useState<string>(
    primaInicialPropuesta ? String(primaInicialPropuesta) : ''
  );
  const [resultado, setResultado] = useState<string>(poliza.resultadoUltimaComprobacion || '');
  const [observaciones, setObservaciones] = useState<string>(poliza.observacionesRenovacion || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Comparativa con IA
  const [comparandoIA, setComparandoIA] = useState(false);
  const [errorIA, setErrorIA] = useState('');
  const [comparativaIA, setComparativaIA] = useState<ResultadoComparativaIA | null>(null);

  const { refDialogo, propsDialogo } = useDialogoAccesible(
    { abierto: isOpen, onCerrar: onClose },
    'Renovación y comparativa de póliza'
  );

  const primaActual = typeof poliza.primaAnual === 'number' && poliza.primaAnual > 0 ? poliza.primaAnual : undefined;
  const primaRenovacion = useMemo(() => {
    const clean = primaRenovacionInput.replace(',', '.').trim();
    if (!clean) return undefined;
    const n = Number(clean);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, [primaRenovacionInput]);

  const diferenciaEuros = useMemo(() => {
    if (primaActual === undefined || primaRenovacion === undefined) return undefined;
    return Number((primaRenovacion - primaActual).toFixed(2));
  }, [primaActual, primaRenovacion]);

  const variacionPorcentual = useMemo(() => {
    if (primaActual === undefined || primaRenovacion === undefined || primaActual <= 0) return undefined;
    return Number((((primaRenovacion - primaActual) / primaActual) * 100).toFixed(1));
  }, [primaActual, primaRenovacion]);

  if (!isOpen) return null;
  const diasRestantes = calcularDiasRestantes(poliza.fechaVencimiento);

  const handleCompararConIA = async () => {
    setErrorIA('');
    if (!primaRenovacion) {
      setErrorIA('Introduce primero el importe de renovación (€/año) que te pide tu aseguradora.');
      return;
    }

    setComparandoIA(true);
    try {
      const resp = await fetch('/api/seguros/comparar-renovacion', {
        method: 'POST',
        headers: await cabecerasIA(),
        body: JSON.stringify({
          aseguradoraActual: poliza.aseguradora,
          tipoPoliza: poliza.tipo,
          primaActual,
          primaRenovacion,
          franquiciaActual: poliza.franquicia,
          coberturasActuales: poliza.coberturas || [],
          exclusionesActuales: poliza.exclusiones || [],
          observaciones: observaciones.trim(),
          inmuebleCiudad: inmueble?.ciudad || '',
          inmuebleSuperficie: inmueble?.superficie || 0,
          rentaMensual: inmueble?.precio ?? inmueble?.rentaMensual ?? 0,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        setErrorIA(data?.error || 'No se pudo obtener la comparativa en este momento.');
        return;
      }
      setComparativaIA(data as ResultadoComparativaIA);
      if (!resultado.trim()) {
        setResultado(
          `Renovación recibida por ${primaRenovacion.toFixed(2)} €/año${
            diferenciaEuros !== undefined ? ` (${diferenciaEuros >= 0 ? '+' : ''}${diferenciaEuros.toFixed(2)} €)` : ''
          }. Comparativa de alternativas revisada.`
        );
      }
    } catch (err) {
      console.error('Error llamando a comparativa de renovación:', err);
      setErrorIA('Error de conexión al consultar las alternativas. Inténtalo de nuevo.');
    } finally {
      setComparandoIA(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resumenFinal =
      resultado.trim() ||
      (primaRenovacion
        ? `Importe de renovación registrado: ${primaRenovacion.toFixed(2)} €/año.`
        : '');

    if (!resumenFinal) {
      setErrorMsg('Indica el importe de renovación o un breve resultado de la comprobación.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const nowIso = new Date().toISOString();
      const userName = currentUser?.nombre || 'Propietario';
      const userId = currentUser?.id;

      const accionHistorial: Record<EstadoRenovacionPoliza, any> = {
        PENDIENTE_RENOVACION: 'COMPROBACION_RENOVACION',
        RENOVACION_SOLICITADA: 'RENOVACION_SOLICITADA',
        RENOVACION_RECIBIDA: 'RENOVACION_RECIBIDA',
        RENOVADA: 'RENOVACION_CONFIRMADA',
        NO_RENOVADA: 'NO_RENOVACION',
        SUSTITUIDA: 'SUSTITUCION',
        VIGENTE: 'ESTADO_MODIFICADO',
        PENDIENTE: 'ESTADO_MODIFICADO',
        CANCELADA: 'CANCELACION',
      };

      const historialItem = crearHistorialPolizaItem(
        userName,
        accionHistorial[estadoRenovacion] || 'COMPROBACION_RENOVACION',
        `Renovación de póliza ${poliza.numeroPoliza}${primaRenovacion ? ` · ${primaRenovacion.toFixed(2)} €/año` : ''}`,
        resumenFinal,
        observaciones.trim() || undefined,
        userId,
        poliza.estadoRenovacion,
        estadoRenovacion
      );

      const comparacionUltima: ComparacionPoliza | undefined =
        primaRenovacion !== undefined
          ? {
              id: `cmp_${Date.now()}`,
              polizaAnteriorId: poliza.id,
              polizaNuevaId: poliza.polizaSiguienteId || poliza.id,
              primaAnterior: primaActual,
              primaNueva: primaRenovacion,
              diferenciaAbsoluta: diferenciaEuros,
              variacionPorcentual,
              coberturasAnadidas: [],
              coberturasEliminadas: [],
              coberturasComunes: poliza.coberturas || [],
              aumentoPrima: diferenciaEuros !== undefined ? diferenciaEuros > 0 : false,
              reduccionCobertura: false,
              aumentoFranquicia: false,
              modificacionLimites: false,
              observaciones: comparativaIA?.resumenAnalisis || observaciones.trim() || undefined,
              fechaComparacion: nowIso,
              generadoPor: userName,
              generadoPorId: userId,
            }
          : poliza.comparacionUltima;

      const polizaActualizada: PolizaSeguro = {
        ...poliza,
        estadoRenovacion,
        fechaUltimaComprobacion: nowIso,
        usuarioUltimaComprobacion: userName,
        usuarioUltimaComprobacionId: userId,
        resultadoUltimaComprobacion: resumenFinal,
        observacionesRenovacion: observaciones.trim() || undefined,
        comparacionUltima,
        comparacionesHistorial: comparacionUltima && primaRenovacion !== undefined
          ? [...(poliza.comparacionesHistorial || []), comparacionUltima]
          : poliza.comparacionesHistorial,
        datosExtraidosRenovacion:
          primaRenovacion !== undefined
            ? {
                ...(poliza.datosExtraidosRenovacion || {
                  confianza: 'ALTA',
                  fechaExtraccion: nowIso,
                  confirmadoUsuario: true,
                }),
                aseguradora: poliza.aseguradora,
                numeroPoliza: poliza.numeroPoliza,
                primaAnual: primaRenovacion,
                fechaExtraccion: nowIso,
                confirmadoUsuario: true,
                confirmadoPor: userName,
                fechaConfirmacion: nowIso,
              }
            : poliza.datosExtraidosRenovacion,
        ...(estadoRenovacion === 'RENOVADA' && primaRenovacion !== undefined
          ? {
              primaAnterior: primaActual ?? poliza.primaAnterior,
              primaAnual: primaRenovacion,
            }
          : {}),
        historial: [...(poliza.historial || []), historialItem],
        updatedAt: nowIso,
        diasRestantes,
        nivelAlertaActual:
          diasRestantes <= 15
            ? 15
            : diasRestantes <= 30
              ? 30
              : diasRestantes <= 45
                ? 45
                : diasRestantes <= 60
                  ? 60
                  : undefined,
      };

      await onSave(polizaActualizada);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(mensajeDeErrorUsuario(err, 'Error al guardar la renovación'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
      <div
        ref={refDialogo}
        {...propsDialogo}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Renovación y comparativa de alternativas</h2>
              <p className="text-xs text-slate-300">
                {poliza.aseguradora} · Nº {poliza.numeroPoliza} · Vence el{' '}
                {new Date(poliza.fechaVencimiento).toLocaleDateString('es-ES')} ({diasRestantes} días)
              </p>
            </div>
          </div>
          <button
            aria-label="Cerrar"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Paso 1: Importe de renovación */}
          <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Euro className="w-4 h-4 text-amber-700" />
                  ¿Qué importe de renovación te pide {poliza.aseguradora}?
                </div>
                <p className="text-[11px] text-amber-900/80 mt-0.5">
                  {primaActual
                    ? `Tu prima actual es ${primaActual.toFixed(2)} €/año. Escribe el nuevo importe para ver la subida y comparar opciones.`
                    : 'Escribe el importe anual propuesto para analizar opciones más económicas o más completas.'}
                </p>
              </div>
              {diferenciaEuros !== undefined && variacionPorcentual !== undefined && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                    diferenciaEuros > 0
                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                      : diferenciaEuros < 0
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {diferenciaEuros > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : diferenciaEuros < 0 ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : null}
                  {diferenciaEuros > 0 ? '+' : ''}
                  {diferenciaEuros.toFixed(2)} € ({variacionPorcentual > 0 ? '+' : ''}
                  {variacionPorcentual}%)
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  id="campo-importe-renovacion"
                  type="number"
                  step="0.01"
                  min="1"
                  value={primaRenovacionInput}
                  onChange={(e) => setPrimaRenovacionInput(e.target.value)}
                  placeholder={primaActual ? `Ej: ${(primaActual * 1.12).toFixed(2)}` : 'Ej: 320.00'}
                  className="w-full pl-3.5 pr-16 py-2.5 bg-white border border-amber-300 rounded-xl text-sm font-bold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                />
                <span className="absolute right-3 top-2.5 text-xs font-semibold text-slate-400">€/año</span>
              </div>

              <button
                type="button"
                onClick={handleCompararConIA}
                disabled={comparandoIA || !primaRenovacion}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                {comparandoIA ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Comparando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Comparar alternativas con IA
                  </>
                )}
              </button>
            </div>

            {errorIA && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorIA}</span>
              </div>
            )}
          </div>

          {/* Resultado Comparativa IA */}
          {comparativaIA && (
            <div className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-2xl space-y-4">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">
                    Comparativa orientativa del mercado
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  IA real (Gemini)
                </span>
              </div>

              <p className="text-xs text-slate-800 leading-relaxed bg-white p-3 rounded-xl border border-indigo-100">
                {comparativaIA.resumenAnalisis}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Más económicas */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                    Alternativas más económicas
                  </div>
                  {comparativaIA.alternativasEconomicas.map((alt, i) => (
                    <div key={i} className="p-3 bg-white border border-emerald-200 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{alt.aseguradoraReferencia}</span>
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          {alt.ahorroEstimadoRango}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{alt.enfoque}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {alt.coberturasClave.slice(0, 3).map((cob, idx) => (
                          <span key={idx} className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                            {cob}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-amber-800 pt-1">
                        <strong>Revisar:</strong> {alt.posiblesRecortesARevisar}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Más completas */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-blue-800 uppercase tracking-wider">
                    Alternativas más completas
                  </div>
                  {comparativaIA.alternativasCompletas.map((alt, i) => (
                    <div key={i} className="p-3 bg-white border border-blue-200 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{alt.aseguradoraReferencia}</span>
                        <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                          {alt.costeOrientativoRango}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{alt.enfoque}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {alt.mejorasClave.slice(0, 3).map((mej, idx) => (
                          <span key={idx} className="text-[10px] bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded">
                            {mej}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-600 pt-1">
                        <strong>Ideal si:</strong> {alt.idealSi}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {comparativaIA.puntosNegociacion.length > 0 && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                    Cómo negociar con {poliza.aseguradora}
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                    {comparativaIA.puntosNegociacion.map((punto, idx) => (
                      <li key={idx}>{punto}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-snug">{comparativaIA.avisoOrientativo}</p>
            </div>
          )}

          {/* Paso 2: Registro de decisión */}
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label
                htmlFor="campo-estado-de-renovacion"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Estado de la renovación *
              </label>
              <select
                value={estadoRenovacion}
                onChange={(e) => setEstadoRenovacion(e.target.value as EstadoRenovacionPoliza)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                id="campo-estado-de-renovacion"
              >
                {Object.entries(ESTADO_RENOVACION_LABELS).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label} — {val.descripcion}
                  </option>
                ))}
              </select>
              {estadoRenovacion === 'RENOVADA' && primaRenovacion !== undefined && (
                <p className="text-[11px] text-emerald-700 mt-1">
                  Al guardar como Renovada, la prima anual pasará a {primaRenovacion.toFixed(2)} € y se conservará la
                  anterior en el historial.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="campo-resultado-de-la-comprobacion"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Resumen de la gestión
              </label>
              <input
                type="text"
                value={resultado}
                onChange={(e) => setResultado(e.target.value)}
                placeholder="Ej: Recibida carta de renovación, pedida rebaja o comparando alternativa..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                id="campo-resultado-de-la-comprobacion"
              />
            </div>

            <div>
              <label
                htmlFor="campo-observaciones"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Notas adicionales
              </label>
              <textarea
                rows={2}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Franquicias, mejoras ofrecidas, teléfono de agente o fecha límite de aviso..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                id="campo-observaciones"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-600 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              {currentUser?.nombre || 'Usuario actual'} · {new Date().toLocaleDateString('es-ES')}
            </span>
            <span className="font-bold text-slate-900">Vence en {diasRestantes} días</span>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl cursor-pointer"
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Guardar renovación
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
