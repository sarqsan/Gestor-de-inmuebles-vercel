import React, { useState, useMemo, useEffect } from 'react';
import {
  ContratoFormalizacion,
  Gasto,
  Inmueble,
  UsuarioApp,
} from '../../types';
import {
  generarResumenFiscalAnual,
  generarHistoricoFiscalInmueble,
  esGastoDeducible,
  validarConsistenciaFiscal,
  ResumenFiscalAnual,
  integrarFiscalConRentabilidad,
  calcularGuiaModelo100,
} from '../../utils/fiscalEngine';
import { claveScope, scopeDeUsuario, subscribeGastosSeguros } from '../../lib/firebase';
import {
  Building2,
  Calendar,
  Euro,
  FileText,
  Filter,
  Receipt,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Users,
  Paperclip,
  History,
  Search,
  BarChart3,
  Wallet,
  PieChart,
  FileCheck2,
  Shield,
  Wrench,
  Copy,
  Check,
  Info,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Percent,
  Plus,
} from 'lucide-react';
import { GestionContratoHistoricoModal } from '../modals/GestionContratoHistoricoModal';

interface FiscalidadSectionProps {
  inmuebles: Inmueble[];
  contratos: ContratoFormalizacion[];
  gastos?: Gasto[];
  currentUser?: UsuarioApp | null;
  onNavigateToInmueble?: (inmuebleId: string) => void;
  onSaveContrato?: (contrato: ContratoFormalizacion) => Promise<void> | void;
}

export const FiscalidadSection: React.FC<FiscalidadSectionProps> = ({
  inmuebles,
  contratos,
  gastos: gastosProp,
  currentUser,
  onNavigateToInmueble,
  onSaveContrato,
}) => {
  const isProfesional = currentUser?.tipoPerfil === 'PROFESIONAL';
  const currentYear = new Date().getFullYear();

  // Suscripción gastos reales si no vienen por prop (reutiliza colección existente, no segunda BD)
  const [gastosState, setGastosState] = useState<Gasto[]>(gastosProp || []);
  useEffect(() => {
    if (gastosProp && gastosProp.length > 0) {
      setGastosState(gastosProp);
      return;
    }
    if (gastosProp && gastosProp.length === 0) {
      // Si prop es array vacío, intentar suscribir igualmente para obtener datos reales de Firestore.
      // BLOQUE 12 · A-01: ámbito canónico (`scopeDeUsuario`, L ∪ E incluido);
      // antes se pasaba el usuario crudo, que no proyecta carteras y dejaba la
      // consulta del gestor sin la unión pid a pid que exigen las reglas.
      const unsub = subscribeGastosSeguros((items) => {
        if (items.length > 0) setGastosState(items);
      }, scopeDeUsuario(currentUser));
      return () => unsub();
    }
  }, [gastosProp, currentUser?.id, claveScope(scopeDeUsuario(currentUser))]);
  const gastos = gastosProp && gastosProp.length > 0 ? gastosProp : gastosState;

  const [selectedInmuebleId, setSelectedInmuebleId] = useState<string>(
    inmuebles.length > 0 ? inmuebles[0].id : ''
  );
  const [selectedEjercicio, setSelectedEjercicio] = useState<number>(currentYear);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [valorConstruccionManual, setValorConstruccionManual] = useState<string>('');
  const [porcentajeReduccion, setPorcentajeReduccion] = useState<number>(50);
  const [porcentajeTitularidad, setPorcentajeTitularidad] = useState<number>(100);
  const [pasoGuia, setPasoGuia] = useState<1 | 2 | 3 | 4>(1);
  const [verTodosLosPasos, setVerTodosLosPasos] = useState<boolean>(false);
  const [contratoExpandidoId, setContratoExpandidoId] = useState<string | null>(null);
  const [casillaCopiada, setCasillaCopiada] = useState<string | null>(null);
  const [showModalContratoAnterior, setShowModalContratoAnterior] = useState<boolean>(false);

  // Profesional denegado
  if (isProfesional) {
    return (
      <div className="space-y-6 pb-12">
        <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-2xs text-center space-y-3">
          <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Acceso restringido - Información fiscal privada</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            El módulo fiscal contiene ingresos, resultados y documentación privada. Solo propietarios autorizados y administradores.
          </p>
        </div>
      </div>
    );
  }

  const ejerciciosDisponibles = useMemo(() => {
    const years = new Set<number>();
    for (let i = 0; i <= 5; i++) years.add(currentYear - i);
    // Derivar de cobros y gastos existentes
    for (const c of contratos) {
      if (c.fechaInicioContrato) {
        const d = new Date(c.fechaInicioContrato);
        if (!isNaN(d.getTime())) years.add(d.getFullYear());
      }
      if (c.registroCobros) {
        for (const cob of c.registroCobros) {
          years.add(cob.anio);
        }
      }
    }
    for (const g of gastos) {
      const fechaStr =
        g.fechaDevengo ||
        g.fechaPago ||
        (g.periodoMesAnio ? `${g.periodoMesAnio}-01` : '');
      if (fechaStr) {
        const d = new Date(fechaStr);
        if (!isNaN(d.getTime())) years.add(d.getFullYear());
      }
      if (g.ejercicioFiscal) years.add(g.ejercicioFiscal);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [contratos, gastos, currentYear]);

  const inmueblesFiltrados = useMemo(() => {
    if (!searchTerm.trim()) return inmuebles;
    const term = searchTerm.toLowerCase();
    return inmuebles.filter(
      (i) =>
        i.direccion.toLowerCase().includes(term) ||
        i.ciudad.toLowerCase().includes(term) ||
        i.id.toLowerCase().includes(term)
    );
  }, [inmuebles, searchTerm]);

  const resumenActual: ResumenFiscalAnual | null = useMemo(() => {
    if (!selectedInmuebleId) return null;
    return generarResumenFiscalAnual(
      selectedInmuebleId,
      selectedEjercicio,
      inmuebles,
      contratos,
      gastos,
      currentUser
    );
  }, [selectedInmuebleId, selectedEjercicio, inmuebles, contratos, gastos, currentUser]);

  const historico = useMemo(() => {
    if (!selectedInmuebleId) return [];
    return generarHistoricoFiscalInmueble(
      selectedInmuebleId,
      ejerciciosDisponibles,
      inmuebles,
      contratos,
      gastos,
      currentUser
    );
  }, [selectedInmuebleId, ejerciciosDisponibles, inmuebles, contratos, gastos, currentUser]);

  const validacion = useMemo(() => {
    if (!resumenActual) return null;
    return validarConsistenciaFiscal(resumenActual);
  }, [resumenActual]);

  const rentabilidad = useMemo(() => {
    if (!resumenActual) return null;
    return integrarFiscalConRentabilidad(resumenActual);
  }, [resumenActual]);

  const inmuebleSeleccionado = useMemo(
    () => inmuebles.find((i) => i.id === selectedInmuebleId) || null,
    [inmuebles, selectedInmuebleId]
  );

  // Guía orientativa casilla por casilla — Modelo 100 (Rendimientos del Capital Inmobiliario)
  const guiaModelo100 = useMemo(() => {
    if (!resumenActual) return null;
    const baseManual = Number(valorConstruccionManual.replace(',', '.'));
    return calcularGuiaModelo100({
      resumen: resumenActual,
      inmueble: inmuebleSeleccionado,
      valorConstruccionManual: Number.isFinite(baseManual) ? baseManual : 0,
      porcentajeReduccion,
      porcentajeTitularidad,
    });
  }, [resumenActual, inmuebleSeleccionado, valorConstruccionManual, porcentajeReduccion, porcentajeTitularidad]);

  const copiarCasilla = (codigo: string, texto: string) => {
    if (!texto) return;
    navigator.clipboard?.writeText(texto).catch(() => undefined);
    setCasillaCopiada(codigo);
    setTimeout(() => setCasillaCopiada((prev) => (prev === codigo ? null : prev)), 1800);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Guía Fiscal IRPF (Modelo 100 — Casilla por Casilla)</h2>
            <p className="text-xs text-slate-500">
              Esta app no se conecta ni envía datos a Hacienda. Calcula qué poner en cada casilla del alquiler a partir de tus ingresos, gastos y contratos cargados.
            </p>
          </div>
        </div>
      </div>

      {/* Selectores */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <Filter className="w-4 h-4 text-indigo-600" />
          <span>Propietario → Inmueble → Fiscalidad → Ejercicio → Resumen</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label htmlFor="campo-inmueble-solo-autorizados" className="block font-semibold text-slate-600 mb-1">Inmueble (solo autorizados)</label>
            <select
              value={selectedInmuebleId}
              onChange={(e) => setSelectedInmuebleId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900"

               id="campo-inmueble-solo-autorizados">
              {inmueblesFiltrados.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.direccion} - {i.ciudad} ({i.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="campo-ejercicio-fiscal" className="block font-semibold text-slate-600 mb-1">Ejercicio Fiscal</label>
            <select
              value={selectedEjercicio}
              onChange={(e) => setSelectedEjercicio(Number(e.target.value))}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900"

               id="campo-ejercicio-fiscal">
              {ejerciciosDisponibles.map((y) => (
                <option key={y} value={y}>
                  Ejercicio {y} {y === currentYear ? '(Actual)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Buscar inmueble</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Dirección, ciudad, ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
            </div>
          </div>
        </div>
      </div>

      {!resumenActual ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-2xs text-center space-y-3">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="font-bold text-slate-700 text-sm">Selecciona un inmueble para ver su fiscalidad anual</p>
          <p className="text-xs text-slate-500">Los datos se derivan de cobros, gastos y contratos existentes, sin duplicar.</p>
        </div>
      ) : (
        <>
          {/* Validación consistencia */}
          {validacion && !validacion.valido && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs space-y-1">
              <div className="font-bold text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>Errores de consistencia fiscal detectados</span>
              </div>
              {validacion.errores.map((e, idx) => (
                <div key={idx} className="text-rose-700">• {e}</div>
              ))}
            </div>
          )}

          {/* Cabecera resumen */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Building2 className="w-6 h-6 text-indigo-300" />
                <div>
                  <h3 className="font-bold text-lg">{resumenActual.inmuebleDireccion}</h3>
                  <p className="text-xs text-slate-300">
                    {resumenActual.inmuebleCiudad} • ID {resumenActual.inmuebleId} • Ejercicio {resumenActual.ejercicio} • Fuente: {resumenActual.fuente}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-3 py-1 bg-indigo-600 rounded-full font-bold">Ejercicio {resumenActual.ejercicio}</span>
                <span className="px-3 py-1 bg-slate-800 border border-slate-700 rounded-full">
                  {resumenActual.diasAlquilados} días alquilados / {resumenActual.diasSinAlquilar} sin alquilar
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-slate-400 block text-[10px] uppercase">Propietario</span>
                <strong className="text-white block">{resumenActual.propietarioNombre || resumenActual.propietarioId || '—'}</strong>
              </div>
              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-slate-400 block text-[10px] uppercase">Contratos / Inquilinos</span>
                <strong className="text-white block">{resumenActual.numContratos} contratos / {resumenActual.numInquilinos} inquilinos</strong>
              </div>
              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-slate-400 block text-[10px] uppercase">Periodos sin alquiler identificables</span>
                <strong className="text-white block">{resumenActual.periodosSinAlquiler.length} periodos</strong>
              </div>
              <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-slate-400 block text-[10px] uppercase">Documentación</span>
                <strong className="text-white block">{resumenActual.numDocumentos} justificantes vinculados</strong>
              </div>
            </div>
          </div>

          {/* Resumen económico principal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-2xs space-y-1 bg-gradient-to-br from-white to-emerald-50/30">
              <div className="flex items-center justify-between text-emerald-700 text-xs font-semibold">
                <span>Ingresos Cobrados</span>
                <Wallet className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-emerald-700 font-mono">
                {resumenActual.ingresos.totalCobrado.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
              </div>
              <div className="text-[11px] text-emerald-600">
                Previstos: {resumenActual.ingresos.totalPrevisto.toLocaleString('es-ES')} € • {resumenActual.ingresos.countCobrados} cobros
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Gastos Totales</span>
                <Receipt className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-2xl font-bold text-slate-900 font-mono">
                {resumenActual.gastos.total.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
              </div>
              <div className="text-[11px] text-slate-500">
                {resumenActual.gastos.countTotal} gastos • {resumenActual.gastos.gastosConJustificante} con justificante
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-blue-100 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-blue-700 text-xs font-semibold">
                <span>Gastos Deducibles</span>
                <Shield className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-bold text-blue-700 font-mono">
                {resumenActual.gastos.totalDeducible.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
              </div>
              <div className="text-[11px] text-blue-600">
                {resumenActual.gastos.countDeducible} deducibles / {resumenActual.gastos.countNoDeducible} no deducibles
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-indigo-200 shadow-2xs space-y-1 bg-gradient-to-br from-white to-indigo-50/40">
              <div className="flex items-center justify-between text-indigo-700 text-xs font-semibold">
                <span>Resultado Neto Operativo</span>
                <TrendingUp className="w-4 h-4 text-indigo-600" />
              </div>
              <div className={`text-2xl font-bold font-mono ${resumenActual.resultadoNetoOperativo >= 0 ? 'text-indigo-700' : 'text-rose-600'}`}>
                {resumenActual.resultadoNetoOperativo.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
              </div>
              <div className="text-[11px] text-slate-500">
                Fórmula: Cobrado - Deducible • Margen {resumenActual.margenOperativo}% • Bruto {resumenActual.resultadoBruto.toLocaleString('es-ES')} €
              </div>
            </div>
          </div>

          {/* ASISTENTE GUIADO PASO A PASO — DECLARACIÓN RENTA WEB (MODELO 100) */}
          {guiaModelo100 && (
            <div className="bg-white rounded-2xl border border-indigo-200 shadow-2xs overflow-hidden">
              {/* Cabecera y configuración rápida */}
              <div className="p-4 sm:p-5 border-b border-indigo-100 bg-indigo-50/70 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileCheck2 className="w-5 h-5 text-indigo-700" />
                      <h3 className="font-bold text-base text-indigo-950">
                        Asistente Guiado Renta Web — Qué poner en cada casilla (Modelo 100 · {resumenActual.ejercicio})
                      </h3>
                    </div>
                    <p className="text-xs text-indigo-900/80 mt-0.5">
                      Sigue los 4 pasos en orden para trasladar cada dato (inmueble, inquilinos, contratos, ingresos, gastos y resultado) a tu borrador de Hacienda.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setVerTodosLosPasos((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        verTodosLosPasos
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-50'
                      }`}
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      {verTodosLosPasos ? 'Viéndose los 4 pasos' : 'Ver los 4 pasos juntos'}
                    </button>
                    {onNavigateToInmueble && (
                      <button
                        type="button"
                        onClick={() => onNavigateToInmueble(resumenActual.inmuebleId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Ficha inmueble
                      </button>
                    )}
                  </div>
                </div>

                {/* Controles fiscales globales (titularidad, amortización, reducción) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white/80 p-3 rounded-xl border border-indigo-100">
                  <div>
                    <label htmlFor="campo-titularidad-irpf" className="block text-[10px] font-bold uppercase text-indigo-900 mb-1">
                      Tu % de titularidad en este inmueble
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[100, 50, 33.33, 25].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setPorcentajeTitularidad(pct)}
                          className={`px-2 py-1 rounded-lg font-bold border text-[11px] ${
                            Math.abs(porcentajeTitularidad - pct) < 0.05
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                      <div className="relative flex items-center">
                        <input
                          id="campo-titularidad-irpf"
                          type="number"
                          min={0.01}
                          max={100}
                          step={0.01}
                          value={porcentajeTitularidad}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val > 0 && val <= 100) {
                              setPorcentajeTitularidad(val);
                            }
                          }}
                          className="w-20 pl-2 pr-6 py-1 bg-white border border-indigo-200 rounded-lg text-xs font-mono text-slate-900"
                        />
                        <Percent className="w-3 h-3 text-slate-400 absolute right-2 pointer-events-none" />
                      </div>
                    </div>
                    {guiaModelo100.esCopropiedad && (
                      <span className="text-[10px] text-indigo-700 block mt-1 font-medium">
                        {porcentajeTitularidad < 100
                          ? `Casillas escaladas automáticamente a tu ${porcentajeTitularidad}% (en Renta Web cada titular declara su parte).`
                          : 'Copropiedad detectada: si declaras al 50%, pulsa "50%" para ajustar las casillas.'}
                      </span>
                    )}
                  </div>

                  <div>
                    <label htmlFor="campo-valor-construccion" className="block text-[10px] font-bold uppercase text-indigo-900 mb-1">
                      Valor construcción (€, sin suelo — Casilla 0117)
                    </label>
                    <input
                      id="campo-valor-construccion"
                      type="text"
                      inputMode="decimal"
                      value={valorConstruccionManual}
                      onChange={(e) => setValorConstruccionManual(e.target.value)}
                      placeholder={
                        guiaModelo100.baseConstruccionAplicada > 0
                          ? `Aplicado: ${guiaModelo100.baseConstruccionAplicada.toLocaleString('es-ES')} €`
                          : guiaModelo100.baseCatastral
                          ? `Catastro total: ${guiaModelo100.baseCatastral}`
                          : 'Ej. 95000'
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="campo-reduccion-irpf" className="block text-[10px] font-bold uppercase text-indigo-900 mb-1">
                      Reducción vivienda habitual (Casilla 0128)
                    </label>
                    <select
                      id="campo-reduccion-irpf"
                      value={guiaModelo100.esAlquilerHabitaciones ? 0 : porcentajeReduccion}
                      disabled={guiaModelo100.esAlquilerHabitaciones}
                      onChange={(e) => setPorcentajeReduccion(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900 disabled:bg-amber-50 disabled:text-amber-900 disabled:border-amber-300"
                    >
                      {guiaModelo100.esAlquilerHabitaciones ? (
                        <option value={0}>0% (Habitaciones — sin reducción)</option>
                      ) : (
                        <>
                          <option value={50}>50% (General desde 2024)</option>
                          <option value={60}>60% (Contrato anterior / rehab.)</option>
                          <option value={70}>70% (Supuesto Ley Vivienda)</option>
                          <option value={90}>90% (Zona tensionada -5%)</option>
                          <option value={0}>0% (Temporada / local / habitaciones)</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                {/* Stepper de los 4 pasos */}
                {!verTodosLosPasos && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {[
                      { n: 1 as const, titulo: '1. Inmueble y Días', sub: 'Casillas 0063 · 0075' },
                      { n: 2 as const, titulo: '2. Inquilinos y Contratos', sub: `${resumenActual.numContratos} contr. · ${resumenActual.numInquilinos} inq.` },
                      { n: 3 as const, titulo: '3. Ingresos y Gastos', sub: 'Casillas 0102 – 0122' },
                      { n: 4 as const, titulo: '4. Resultado y Justif.', sub: 'Casillas 0124 · 0128 · 0135' },
                    ].map((st) => {
                      const active = pasoGuia === st.n;
                      return (
                        <button
                          key={st.n}
                          type="button"
                          onClick={() => setPasoGuia(st.n)}
                          className={`text-left px-3 py-2.5 rounded-xl border transition-all ${
                            active
                              ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                              : 'bg-white text-slate-700 border-indigo-100 hover:border-indigo-300'
                          }`}
                        >
                          <div className="font-bold text-xs">{st.titulo}</div>
                          <div className={`text-[10px] mt-0.5 ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                            {st.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Alertas fiscales transversales */}
              {guiaModelo100.esAlquilerHabitaciones && (
                <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Alquiler por habitaciones:</strong> no se aplican las reducciones/deducciones por vivienda habitual en el IRPF (50%, 60%, 70% o 90%). La casilla <strong>0128</strong> se fija automáticamente al <strong>0%</strong>.
                  </span>
                </div>
              )}

              {guiaModelo100.esAlquilerMixto && (
                <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Modalidad mixta en {resumenActual.ejercicio}:</strong> este inmueble tiene contratos de vivienda completa y por habitaciones en el mismo ejercicio. Recuerda que los ingresos por habitaciones no tienen reducción por vivienda habitual y deben declararse por separado.
                  </span>
                </div>
              )}

              {guiaModelo100.excesoInteresesReparacion > 0 && (
                <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Aviso: tus intereses y gastos de reparación superan los ingresos cobrados en{' '}
                    <strong>{guiaModelo100.excesoInteresesReparacion.toFixed(2)} €</strong>. En IRPF ese exceso no se pierde: puede deducirse en los 4 ejercicios siguientes.
                  </span>
                </div>
              )}

              <div className="p-4 sm:p-5 space-y-6">
                {/* PASO 1: IDENTIFICACIÓN Y DÍAS */}
                {(verTodosLosPasos || pasoGuia === 1) && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-sm text-slate-900">
                          Paso 1 · Identificación del inmueble, titularidad y días en Renta Web
                        </h4>
                        <p className="text-xs text-slate-500">
                          En el apartado «Bienes inmuebles no afectos a actividades económicas», comprueba tu referencia catastral, tu % de propiedad y los días arrendados.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                        Titularidad: {guiaModelo100.porcentajeTitularidad}%
                      </span>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 w-20">Casilla</th>
                            <th className="py-2.5 px-3">Concepto y explicación</th>
                            <th className="py-2.5 px-3 text-right w-40">Valor a poner</th>
                            <th className="py-2.5 px-3 text-right w-24">Copiar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {guiaModelo100.casillas
                            .filter((c) => c.apartado === 'IDENTIFICACION')
                            .map((c) => (
                              <tr key={c.codigo} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 align-top">
                                  <span className="inline-block font-mono font-black text-indigo-800 bg-indigo-100/80 border border-indigo-200 rounded-md px-2 py-0.5 text-[11px]">
                                    {c.codigo}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <div className="font-bold text-slate-800">{c.concepto}</div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">{c.nota}</div>
                                </td>
                                <td className="py-2.5 px-3 text-right align-top font-mono font-bold text-slate-900">
                                  {c.valor}
                                </td>
                                <td className="py-2.5 px-3 text-right align-top">
                                  <button
                                    type="button"
                                    disabled={!c.copiar}
                                    onClick={() => copiarCasilla(c.codigo, c.copiar)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-[11px] font-semibold text-slate-700"
                                  >
                                    {casillaCopiada === c.codigo ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        Copiado
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copiar
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>

                    {guiaModelo100.diasDisposicion > 0 && (
                      <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2">
                        <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>Uso adicional «A disposición de sus titulares» ({guiaModelo100.diasDisposicion} días):</strong> en Renta Web indica <strong>{guiaModelo100.diasAlquilados} días</strong> en «Arrendamiento» y <strong>{guiaModelo100.diasDisposicion} días</strong> en «A disposición de sus titulares» (imputación de rentas por los días vacíos del ejercicio).
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* PASO 2: TODOS LOS INQUILINOS Y CONTRATOS DEL EJERCICIO */}
                {(verTodosLosPasos || pasoGuia === 2) && (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-sm text-slate-900">
                          Paso 2 · Datos de todos los inquilinos y contratos de {resumenActual.ejercicio}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Renta Web solicita el NIF/DNI de los arrendatarios, fechas del contrato y el importe percibido por cada contrato durante la anualidad.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-bold">
                          {resumenActual.periodosOcupacion.length} contrato(s) · {resumenActual.numInquilinos} inquilino(s)
                        </span>
                        {onSaveContrato && inmuebles.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowModalContratoAnterior(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Añadir contrato anterior</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {resumenActual.periodosOcupacion.length > 1 && (
                      <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2">
                        <Users className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                        <span>
                          <strong>Hubo {resumenActual.periodosOcupacion.length} contratos en {resumenActual.ejercicio}:</strong> en Renta Web puedes añadir varios arrendamientos distintos en el mismo inmueble pulsando <em>«Alta arrendamiento adicional»</em> e indicando cada contrato con su NIF, fechas e importe correspondiente.
                        </span>
                      </div>
                    )}

                    {resumenActual.periodosOcupacion.length === 0 ? (
                      <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 space-y-3">
                        <p>No hay contratos ni cobros registrados en {resumenActual.ejercicio} para este inmueble.</p>
                        {onSaveContrato && inmuebles.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowModalContratoAnterior(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Añadir contrato anterior</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {resumenActual.periodosOcupacion.map((p, idx) => {
                          const cobrosContrato = resumenActual.ingresos.cobros.filter(
                            (cb) => cb.contratoId === p.contratoId && cb.estado !== 'ANULADO'
                          );
                          const cuotaDeclaranteContrato =
                            Math.round(
                              p.ingresosCobradosEjercicio * (guiaModelo100.porcentajeTitularidad / 100) * 100
                            ) / 100;
                          const formatearFechaES = (iso?: string) => {
                            if (!iso) return 'Vigente';
                            const partes = iso.split('T')[0].split('-');
                            return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : iso;
                          };
                          const expandido = contratoExpandidoId === p.contratoId;
                          const esBaja =
                            p.esVigente === false ||
                            p.estadoContrato === 'FINALIZADO' ||
                            p.estadoContrato === 'RESCINDIDO' ||
                            p.estadoContrato === 'CANCELADO';

                          return (
                            <div
                              key={p.contratoId}
                              className={`rounded-xl border p-4 space-y-3 ${
                                esBaja ? 'bg-slate-50/70 border-slate-200' : 'bg-white border-emerald-200'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold">
                                    Contrato #{idx + 1}
                                  </span>
                                  <span className="font-bold text-sm text-slate-900">{p.inquilinoNombre}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                      esBaja
                                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    {esBaja ? 'Finalizado / Histórico' : 'Vigente'}
                                  </span>
                                  {p.modalidadAlquiler === 'habitaciones' && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                      Habitación{p.habitacionIdentificador ? ` · ${p.habitacionIdentificador}` : ''}
                                    </span>
                                  )}
                                </div>

                                <div className="text-right font-mono">
                                  <span className="text-[10px] uppercase text-slate-500 block">
                                    Total percibido en {resumenActual.ejercicio}
                                  </span>
                                  <strong className="text-sm text-emerald-700">
                                    {p.ingresosCobradosEjercicio.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
                                  </strong>
                                  {guiaModelo100.porcentajeTitularidad < 100 && (
                                    <span className="block text-[11px] text-indigo-700 font-bold">
                                      Tu {guiaModelo100.porcentajeTitularidad}%: {cuotaDeclaranteContrato.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="text-[10px] uppercase text-slate-500 block">NIF / DNI Inquilino</span>
                                    {p.inquilinoDni ? (
                                      <strong className="font-mono text-slate-900">{p.inquilinoDni}</strong>
                                    ) : (
                                      <span className="text-amber-700 font-semibold">Pendiente de completar</span>
                                    )}
                                  </div>
                                  {p.inquilinoDni && (
                                    <button
                                      type="button"
                                      onClick={() => copiarCasilla(`dni-${p.contratoId}`, p.inquilinoDni || '')}
                                      className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 shrink-0"
                                      title="Copiar DNI"
                                    >
                                      {casillaCopiada === `dni-${p.contratoId}` ? (
                                        <Check className="w-3 h-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3 h-3 text-slate-600" />
                                      )}
                                    </button>
                                  )}
                                </div>

                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                                  <span className="text-[10px] uppercase text-slate-500 block">Fecha inicio contrato</span>
                                  <strong className="font-mono text-slate-900">{formatearFechaES(p.fechaInicio)}</strong>
                                </div>

                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                                  <span className="text-[10px] uppercase text-slate-500 block">Fecha fin / salida</span>
                                  <strong className="font-mono text-slate-900">{formatearFechaES(p.fechaFin)}</strong>
                                </div>

                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="text-[10px] uppercase text-slate-500 block">Días y renta en {resumenActual.ejercicio}</span>
                                    <strong className="font-mono text-slate-900">
                                      {p.diasAlquiladosEjercicio} días · {p.rentaMensual} €/mes
                                    </strong>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copiarCasilla(
                                        `imp-${p.contratoId}`,
                                        (guiaModelo100.porcentajeTitularidad < 100
                                          ? cuotaDeclaranteContrato
                                          : p.ingresosCobradosEjercicio
                                        )
                                          .toFixed(2)
                                          .replace('.', ',')
                                      )
                                    }
                                    className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700 shrink-0"
                                  >
                                    {casillaCopiada === `imp-${p.contratoId}` ? 'Copiado' : 'Copiar €'}
                                  </button>
                                </div>
                              </div>

                              {(p.tieneCotitular || p.cotitularNombre) && (
                                <div className="p-2.5 rounded-lg bg-indigo-50/50 border border-indigo-100 text-xs flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    <strong>Cotitular del contrato:</strong> {p.cotitularNombre || '—'}{' '}
                                    {p.cotitularDni ? `· NIF ${p.cotitularDni}` : '· NIF pendiente'}
                                  </span>
                                  {p.cotitularDni && (
                                    <button
                                      type="button"
                                      onClick={() => copiarCasilla(`codni-${p.contratoId}`, p.cotitularDni || '')}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-indigo-200 text-[11px] font-semibold text-indigo-800"
                                    >
                                      {casillaCopiada === `codni-${p.contratoId}` ? 'Copiado' : 'Copiar NIF cotitular'}
                                    </button>
                                  )}
                                </div>
                              )}

                              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                                <span>
                                  {p.numCobrosEfectivos ?? cobrosContrato.length} cuota(s) en {resumenActual.ejercicio}
                                  {p.motivoBaja ? ` · Motivo cierre: ${p.motivoBaja}` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setContratoExpandidoId(expandido ? null : p.contratoId)}
                                  className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:text-indigo-900"
                                >
                                  {expandido ? (
                                    <>
                                      <ChevronUp className="w-3.5 h-3.5" />
                                      Ocultar desglose mensual
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="w-3.5 h-3.5" />
                                      Ver cuotas mes a mes ({cobrosContrato.length})
                                    </>
                                  )}
                                </button>
                              </div>

                              {expandido && cobrosContrato.length > 0 && (
                                <div className="border-t border-slate-200 pt-2 overflow-x-auto">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="text-slate-500 uppercase text-[10px]">
                                      <tr>
                                        <th className="py-1 px-2">Mes</th>
                                        <th className="py-1 px-2">Estado</th>
                                        <th className="py-1 px-2 text-right">Previsto</th>
                                        <th className="py-1 px-2 text-right">Cobrado</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {cobrosContrato.map((cb) => (
                                        <tr key={cb.id}>
                                          <td className="py-1 px-2 font-semibold">{cb.nombreMes}</td>
                                          <td className="py-1 px-2">{cb.estado}</td>
                                          <td className="py-1 px-2 text-right font-mono">{cb.importePrevisto.toFixed(2)} €</td>
                                          <td className="py-1 px-2 text-right font-mono font-bold text-emerald-700">
                                            {cb.importeRecibido.toFixed(2)} €
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* PASO 3: INGRESOS Y GASTOS DEDUCIBLES (CASILLAS 0102 - 0122) */}
                {(verTodosLosPasos || pasoGuia === 3) && (
                  <div className="space-y-3">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900">
                        Paso 3 · Ingresos íntegros y gastos deducibles (Casillas 0102 a 0122)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Introduce estos importes en la sección de ingresos y gastos deducibles del inmueble en Renta Web. Si declaras menos del 100%, los valores ya están prorrateados a tu {guiaModelo100.porcentajeTitularidad}%.
                      </p>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 w-20">Casilla</th>
                            <th className="py-2.5 px-3">Concepto y cómo meterlo en Renta Web</th>
                            <th className="py-2.5 px-3 text-right w-44">Tu importe ({guiaModelo100.porcentajeTitularidad}%)</th>
                            <th className="py-2.5 px-3 text-right w-24">Copiar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {guiaModelo100.casillas
                            .filter((c) => c.apartado === 'INGRESOS' || c.apartado === 'GASTOS')
                            .map((c) => (
                              <tr
                                key={c.codigo}
                                className={c.destacado ? 'bg-indigo-50/40' : 'hover:bg-slate-50/70'}
                              >
                                <td className="py-2.5 px-3 align-top">
                                  <span className="inline-block font-mono font-black text-indigo-800 bg-indigo-100/80 border border-indigo-200 rounded-md px-2 py-0.5 text-[11px]">
                                    {c.codigo}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <div className={`font-bold ${c.destacado ? 'text-indigo-950' : 'text-slate-800'}`}>
                                    {c.concepto}
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">{c.nota}</div>
                                </td>
                                <td className="py-2.5 px-3 text-right align-top font-mono">
                                  <div className={`font-bold ${c.destacado ? 'text-indigo-800 text-sm' : 'text-slate-900'}`}>
                                    {c.valor}
                                  </div>
                                  {c.valorTotal100 && (
                                    <div className="text-[10px] text-slate-500">{c.valorTotal100}</div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right align-top">
                                  <button
                                    type="button"
                                    disabled={!c.copiar}
                                    onClick={() => copiarCasilla(c.codigo, c.copiar)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-[11px] font-semibold text-slate-700"
                                  >
                                    {casillaCopiada === c.codigo ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        Copiado
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copiar
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* PASO 4: RENDIMIENTO NETO, REDUCCIÓN Y REVISIÓN */}
                {(verTodosLosPasos || pasoGuia === 4) && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900">
                        Paso 4 · Rendimiento neto, reducción vivienda y checklist de revisión (Casillas 0124 – 0135)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Comprueba que el rendimiento neto reducido coincida con tu borrador y verifica que conservas los justificantes de cobros y facturas.
                      </p>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 w-20">Casilla</th>
                            <th className="py-2.5 px-3">Concepto y explicación</th>
                            <th className="py-2.5 px-3 text-right w-40">Valor orientativo</th>
                            <th className="py-2.5 px-3 text-right w-24">Copiar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {guiaModelo100.casillas
                            .filter((c) => c.apartado === 'RESULTADO')
                            .map((c) => (
                              <tr
                                key={c.codigo}
                                className={c.destacado ? 'bg-indigo-50/40' : 'hover:bg-slate-50/70'}
                              >
                                <td className="py-2.5 px-3 align-top">
                                  <span className="inline-block font-mono font-black text-indigo-800 bg-indigo-100/80 border border-indigo-200 rounded-md px-2 py-0.5 text-[11px]">
                                    {c.codigo}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 align-top">
                                  <div className={`font-bold ${c.destacado ? 'text-indigo-950' : 'text-slate-800'}`}>
                                    {c.concepto}
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">{c.nota}</div>
                                </td>
                                <td className={`py-2.5 px-3 text-right align-top font-mono font-bold ${c.destacado ? 'text-indigo-800 text-sm' : 'text-slate-900'}`}>
                                  {c.valor}
                                </td>
                                <td className="py-2.5 px-3 text-right align-top">
                                  <button
                                    type="button"
                                    disabled={!c.copiar}
                                    onClick={() => copiarCasilla(c.codigo, c.copiar)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-[11px] font-semibold text-slate-700"
                                  >
                                    {casillaCopiada === c.codigo ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        Copiado
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copiar
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Checklist rápido pre-presentación */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className={`p-3 rounded-xl border flex items-center gap-2 ${guiaModelo100.refCatastral ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                        {guiaModelo100.refCatastral ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                        <span>Referencia catastral (0063): {guiaModelo100.refCatastral ? 'Lista' : 'Falta completar en ficha'}</span>
                      </div>
                      <div className={`p-3 rounded-xl border flex items-center gap-2 ${resumenActual.periodosOcupacion.every((p) => Boolean(p.inquilinoDni)) ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                        {resumenActual.periodosOcupacion.every((p) => Boolean(p.inquilinoDni)) ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                        <span>
                          NIF/DNI de todos los inquilinos:{' '}
                          {resumenActual.periodosOcupacion.every((p) => Boolean(p.inquilinoDni))
                            ? 'Completos'
                            : 'Hay contrato(s) sin DNI cargado'}
                        </span>
                      </div>
                      <div className={`p-3 rounded-xl border flex items-center gap-2 ${guiaModelo100.baseConstruccionAplicada > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                        {guiaModelo100.baseConstruccionAplicada > 0 ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                        <span>
                          Amortización (0117):{' '}
                          {guiaModelo100.baseConstruccionAplicada > 0
                            ? `${guiaModelo100.amortizacion0117.toFixed(2)} € calculados`
                            : 'Introduce valor construcción arriba para aprovechar el 3%'}
                        </span>
                      </div>
                      <div className={`p-3 rounded-xl border flex items-center gap-2 ${resumenActual.gastos.gastosSinJustificante === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                        {resumenActual.gastos.gastosSinJustificante === 0 ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                        <span>
                          Facturas/justificantes gastos: {resumenActual.gastos.gastosConJustificante} con archivo /{' '}
                          {resumenActual.gastos.gastosSinJustificante} sin adjuntar
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Controles Anterior / Siguiente paso */}
                {!verTodosLosPasos && (
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={pasoGuia === 1}
                      onClick={() => setPasoGuia((p) => (p > 1 ? ((p - 1) as 1 | 2 | 3 | 4) : p))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Paso anterior
                    </button>
                    <span className="text-xs font-semibold text-slate-500">
                      Paso {pasoGuia} de 4
                    </span>
                    <button
                      type="button"
                      disabled={pasoGuia === 4}
                      onClick={() => setPasoGuia((p) => (p < 4 ? ((p + 1) as 1 | 2 | 3 | 4) : p))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-xs font-bold text-white"
                    >
                      Siguiente paso
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Ingresos detalle */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-slate-900">Ingresos del Ejercicio {resumenActual.ejercicio} (reutiliza cobros existentes, no copia física)</h3>
              </div>
              <span className="text-[11px] text-slate-500">
                {resumenActual.ingresos.countTotal} cobros • Previsto {resumenActual.ingresos.totalPrevisto}€ • Pendiente {resumenActual.ingresos.totalPendiente}€ • Impagado {resumenActual.ingresos.totalImpagado}€ • Parcial {resumenActual.ingresos.totalParcial}€ • Anulado {resumenActual.ingresos.totalAnulado}€
              </span>
            </div>

            {resumenActual.ingresos.cobros.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 italic">Sin ingresos en este ejercicio (inmueble sin ingresos / sin actividad).</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Mes</th>
                      <th className="py-2 px-3">Inquilino / Contrato</th>
                      <th className="py-2 px-3 text-right">Previsto</th>
                      <th className="py-2 px-3 text-right">Cobrado</th>
                      <th className="py-2 px-3 text-right">Pendiente</th>
                      <th className="py-2 px-3 text-center">Estado</th>
                      <th className="py-2 px-3">Justificante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {resumenActual.ingresos.cobros.map((c) => {
                      const pendiente = (c.importePrevisto || 0) - (c.importeRecibido || 0);
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-bold">{c.nombreMes}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold">{c.inquilinoNombre}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{c.contratoId.slice(0, 12)} • {c.periodoMesAnio}</div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono">{c.importePrevisto.toFixed(2)} €</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">{c.importeRecibido.toFixed(2)} €</td>
                          <td className="py-2 px-3 text-right font-mono text-rose-600">{pendiente.toFixed(2)} €</td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${c.estado === 'PAGADO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : c.estado === 'IMPAGADO' ? 'bg-rose-50 text-rose-700 border-rose-200' : c.estado === 'PAGADO_PARCIAL' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                              {c.estado}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            {c.justificante ? (
                              <a href={c.justificante.url || c.justificante.downloadURL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                                <Paperclip className="w-3 h-3" />
                                <span className="truncate max-w-[100px]">{c.justificante.nombreArchivo}</span>
                              </a>
                            ) : (
                              <span className="text-slate-300">— sin justificante</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Gastos detalle */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">Gastos del Ejercicio {resumenActual.ejercicio} (reutiliza gastos existentes)</h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Deducibles {resumenActual.gastos.totalDeducible}€ • No deducibles {resumenActual.gastos.totalNoDeducible}€ • Con justificante {resumenActual.gastos.gastosConJustificante} • Sin justificante {resumenActual.gastos.gastosSinJustificante} • OT {resumenActual.gastos.gastosVinculadosOT} • Seguro {resumenActual.gastos.gastosVinculadosSeguro}
              </span>
            </div>

            {resumenActual.gastos.gastos.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 italic">Sin gastos en este ejercicio (inmueble sin gastos / sin actividad).</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Fecha / Concepto</th>
                      <th className="py-2 px-3">Categoría / Deducible</th>
                      <th className="py-2 px-3 text-right">Importe</th>
                      <th className="py-2 px-3">Proveedor / OT / Seguro</th>
                      <th className="py-2 px-3">Justificante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {resumenActual.gastos.gastos.map((g) => (
                      <tr key={g.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <div className="font-semibold">
                            {(g.fechaDevengo || g.fechaPago || g.periodoMesAnio || (g as any).fecha || '—')} - {g.concepto}
                          </div>
                          <div className="text-[10px] text-slate-400">{g.id.slice(0, 12)} • Estado {g.estado}</div>
                        </td>
                        <td className="py-2 px-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-slate-50 border-slate-200">{g.categoria}</span>
                          <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${esGastoDeducible(g) ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                            {esGastoDeducible(g) ? 'DEDUCIBLE' : 'NO DEDUCIBLE'}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold">{g.importe.toFixed(2)} €</td>
                        <td className="py-2 px-3 text-[11px]">
                          <div>{g.proveedor || '—'}</div>
                          <div className="text-slate-400">
                            {g.trabajoId ? `OT ${g.trabajoId.slice(0, 8)} • ` : ''}{g.incidenciaId ? `Inc ${g.incidenciaId.slice(0, 8)} • ` : ''}{g.categoria === 'SEGUROS' ? 'Seguro' : ''}
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          {g.documento ? (
                            <a href={g.documento.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                              <Paperclip className="w-3 h-3" />
                              <span className="truncate max-w-[100px]">{g.documento.nombre}</span>
                            </a>
                          ) : (
                            <span className="text-slate-300">— sin justificante</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Por categoría */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-1"><PieChart className="w-4 h-4 text-blue-600" /> Gastos por categoría (totales)</h4>
                <div className="space-y-1">
                  {Object.entries(resumenActual.gastos.porCategoria).map(([cat, imp]) => (
                    <div key={cat} className="flex justify-between font-mono text-[11px]">
                      <span>{cat}</span><strong>{(imp as number).toFixed(2)} €</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 mb-2">Deducibles por categoría</h4>
                <div className="space-y-1">
                  {Object.entries(resumenActual.gastos.porCategoriaDeducible).map(([cat, imp]) => (
                    <div key={cat} className="flex justify-between font-mono text-[11px]">
                      <span>{cat}</span><strong className="text-blue-700">{(imp as number).toFixed(2)} €</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 mb-2">No deducibles por categoría</h4>
                <div className="space-y-1">
                  {Object.entries(resumenActual.gastos.porCategoriaNoDeducible).map(([cat, imp]) => (
                    <div key={cat} className="flex justify-between font-mono text-[11px]">
                      <span>{cat}</span><strong className="text-amber-700">{(imp as number).toFixed(2)} €</strong>
                    </div>
                  ))}
                  {Object.keys(resumenActual.gastos.porCategoriaNoDeducible).length === 0 && (
                    <span className="text-slate-400 italic">Ninguno</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Contratos / Inquilinos / Ocupación */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-sm text-slate-900">Sucesión Inquilinos / Contratos - Ejercicio {resumenActual.ejercicio} (sin sobrescribir histórico)</h3>
              </div>
              {onSaveContrato && inmuebles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowModalContratoAnterior(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <History className="w-3.5 h-3.5 text-indigo-600" />
                  <span>+ Añadir contrato anterior</span>
                </button>
              )}
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-indigo-800 block">Días alquilados / sin alquilar</span>
                  <strong className="block mt-1">{resumenActual.diasAlquilados} días alquilados / {resumenActual.diasSinAlquilar} días sin alquilar</strong>
                  <span className="text-[11px] text-indigo-600">{resumenActual.numContratos} contratos, {resumenActual.numInquilinos} inquilinos únicos</span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-600 block">Periodos alquilados identificables</span>
                  <div className="mt-1 space-y-1">
                    {resumenActual.periodosAlquilados.map((p, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{p.inicio} → {p.fin}</span><strong>{p.inquilino}</strong>
                      </div>
                    ))}
                    {resumenActual.periodosAlquilados.length === 0 && <span className="text-slate-400 italic">Sin ocupación identificable</span>}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b">
                    <tr>
                      <th className="py-2 px-3">Contrato / Inquilino</th>
                      <th className="py-2 px-3">Periodo ocupación</th>
                      <th className="py-2 px-3 text-right">Días ejercicio</th>
                      <th className="py-2 px-3 text-right">Renta / Previsto / Cobrado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resumenActual.periodosOcupacion.map((p) => (
                      <tr key={p.contratoId} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <div className="font-bold">{p.inquilinoNombre}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{p.contratoId.slice(0, 12)} • {p.inquilinoId.slice(0, 8)} {p.inquilinoDni ? `• ${p.inquilinoDni}` : ''}</div>
                        </td>
                        <td className="py-2 px-3">{p.fechaInicio} → {p.fechaFin || 'vigente'}</td>
                        <td className="py-2 px-3 text-right font-mono">{p.diasAlquiladosEjercicio}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          <div>{p.rentaMensual}€/mes</div>
                          <div className="text-[11px]">Prev {p.ingresosPrevistosEjercicio}€ / Cob {p.ingresosCobradosEjercicio}€</div>
                        </td>
                      </tr>
                    ))}
                    {resumenActual.periodosOcupacion.length === 0 && (
                      <tr><td colSpan={4} className="py-6 text-center text-slate-400 italic">Inmueble sin actividad en {resumenActual.ejercicio}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {resumenActual.periodosSinAlquiler.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-700 mb-1">Periodos sin alquiler identificables con datos existentes</h4>
                  <div className="flex flex-wrap gap-2">
                    {resumenActual.periodosSinAlquiler.map((p, idx) => (
                      <span key={idx} className="px-2 py-1 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-[11px] font-mono">
                        {p.inicio} → {p.fin} ({p.dias} días)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Documentación fiscal */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-sm text-slate-900">Documentación Fiscal {resumenActual.ejercicio} - Reutiliza referencias Storage, no duplica archivos</h3>
            </div>
            <div className="p-4">
              {resumenActual.documentacion.length === 0 ? (
                <div className="text-xs text-slate-400 italic text-center py-6">Sin documentación vinculada (gastos sin justificante / cobros sin justificante).</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {resumenActual.documentacion.map((doc) => (
                    <div key={doc.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                      <div className="truncate">
                        <div className="font-bold truncate flex items-center gap-1">
                          <Paperclip className="w-3 h-3 text-blue-600" />
                          <span className="truncate">{doc.nombreArchivo}</span>
                          <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] border ${doc.tipo === 'INGRESO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>{doc.tipo}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{doc.concepto} • {doc.fecha} • {doc.importe}€ • Ref {doc.referenciaId.slice(0, 8)}</div>
                        <div className="text-[10px] text-slate-400 font-mono truncate">{doc.storagePath || 'sin storagePath'}</div>
                      </div>
                      {doc.downloadURL || doc.url ? (
                        <a href={doc.downloadURL || doc.url} target="_blank" rel="noreferrer" className="ml-2 px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold hover:bg-slate-100 shrink-0">Ver</a>
                      ) : (
                        <span className="text-slate-300 text-[10px]">—</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Rentabilidad integración */}
          {rentabilidad && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <span>Rentabilidad integrada (reutiliza motor existente, no segundo motor)</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl"><span className="block text-[10px] text-slate-500 uppercase">Ingresos</span><strong className="block text-sm">{rentabilidad.ingresos} €</strong></div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl"><span className="block text-[10px] text-slate-500 uppercase">Gastos totales</span><strong className="block text-sm">{rentabilidad.gastos} €</strong></div>
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl"><span className="block text-[10px] text-blue-700 uppercase">Gastos deducibles</span><strong className="block text-sm text-blue-700">{rentabilidad.gastosDeducibles} €</strong></div>
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl"><span className="block text-[10px] text-indigo-700 uppercase">Resultado neto / Rentabilidad</span><strong className="block text-sm text-indigo-700">{rentabilidad.resultadoNeto} € / {rentabilidad.rentabilidadEstimada}%</strong></div>
              </div>
            </div>
          )}

          {/* Histórico anual */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-600" />
              <h3 className="font-bold text-sm text-slate-900">Histórico Anual - Consulta 2024/2025/2026 independiente, datos derivados no sobrescritos</h3>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {historico.map((h) => (
                  <button
                    key={h.ejercicio}
                    onClick={() => setSelectedEjercicio(h.ejercicio)}
                    className={`p-3 rounded-xl border text-left space-y-1 transition-all ${h.ejercicio === selectedEjercicio ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-200' : 'bg-slate-50 border-slate-200 hover:bg-white hover:border-indigo-200'}`}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="font-bold">Ejercicio {h.ejercicio}</strong>
                      <span className={`font-mono font-bold ${h.resultadoNetoOperativo >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{h.resultadoNetoOperativo.toFixed(0)} € neto</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Cobrado {h.ingresos.totalCobrado}€ / Gastos {h.gastos.total}€ / Deducible {h.gastos.totalDeducible}€ • {h.numContratos} contratos • {h.diasAlquilados} días alquilados
                    </div>
                    <div className="text-[10px] text-slate-400">Fuente: {h.fuente} • {h.numDocumentos} docs</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Nota IRPF */}
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 space-y-1">
            <div className="font-bold flex items-center gap-1"><Shield className="w-4 h-4 text-amber-600" /> Sin conexión ni presentación ante Hacienda</div>
            <p>Esta aplicación prepara los importes casilla por casilla a partir de tus datos cargados para facilitar tu declaración. No está conectada con la AEAT ni sustituye la revisión de un asesor fiscal (por ejemplo, amortización exacta, arrastres de años previos o reducciones especiales).</p>
          </div>
        </>
      )}

      {showModalContratoAnterior && onSaveContrato && (
        <GestionContratoHistoricoModal
          modo="HISTORICO"
          abierto={showModalContratoAnterior}
          onCerrar={() => setShowModalContratoAnterior(false)}
          inmuebles={inmuebles}
          inmuebleIdInicial={selectedInmuebleId || inmuebles[0]?.id}
          currentUser={currentUser}
          onGuardarContrato={async (nuevo) => {
            await onSaveContrato(nuevo);
            if (nuevo.inmuebleId && nuevo.inmuebleId !== selectedInmuebleId) {
              setSelectedInmuebleId(nuevo.inmuebleId);
            }
          }}
        />
      )}
    </div>
  );
};
