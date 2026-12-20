import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  Clock,
  History,
  Landmark,
  LayoutList,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserMinus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CategoriaGasto,
  CobroPeriodo,
  ContratoFormalizacion,
  EstadoCobroAlquiler,
  Gasto,
  GastoRecurrente,
  Inmueble,
  Prestamo,
  Propietario,
  UsuarioApp,
} from '../../types';
import { CATEGORIAS_GASTO, categoriaDef, ESTADO_GASTO_LABEL } from '../../utils/gastosEngine';
import { MESES_NOMBRES, rentaVigenteEnPeriodo } from '../../utils/cobrosEngine';
import { formatDate } from '../../utils/formatters';
import { CobrosSection } from './CobrosSection';
import { GastosSection } from './GastosSection';
import { GastoModal } from '../modals/GastoModal';
import {
  GestionContratoHistoricoModal,
  ModoGestionContrato,
} from '../modals/GestionContratoHistoricoModal';

export type VistaIngresosGastos =
  | 'movimientos'
  | 'cobros'
  | 'gastos'
  | 'recurrentes'
  | 'prestamos'
  | 'rentabilidad';

interface IngresosYGastosSectionProps {
  contratos: ContratoFormalizacion[];
  cobros: CobroPeriodo[];
  gastos: Gasto[];
  recurrentes: GastoRecurrente[];
  prestamos: Prestamo[];
  inmuebles: Inmueble[];
  propietarios?: Propietario[];
  currentUser?: UsuarioApp | null;
  vistaInicial?: VistaIngresosGastos;
  /** Incremento externo desde el Dashboard para abrir directamente el alta de ingreso/gasto. */
  abrirNuevoAlEntrar?: number;
  onConsumedAbrirNuevo?: () => void;
  onSaveContrato: (contrato: ContratoFormalizacion) => Promise<void> | void;
  puedeEditarContrato?: (contrato: ContratoFormalizacion) => boolean;
  onSaveGasto: (gasto: Gasto) => Promise<Gasto | void> | Gasto | void;
  onDeleteGasto: (gastoId: string) => Promise<void> | void;
  onSaveRecurrente: (plantilla: GastoRecurrente) => Promise<void> | void;
  onDeleteRecurrente: (plantillaId: string) => Promise<void> | void;
  onSavePrestamo: (prestamo: Prestamo) => Promise<void> | void;
  onDeletePrestamo: (prestamoId: string) => Promise<void> | void;
  onUpdateInmueble?: (inmueble: Inmueble) => Promise<void> | void;
  onNavigateToInmueble?: (inmuebleId: string) => void;
}

const euro = (n: number): string =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);

const esCobroPagado = (estado?: string): boolean =>
  estado === 'RECIBIDO' || estado === 'VERIFICADO' || estado === 'PAGADO';

interface MovimientoUnificado {
  id: string;
  clase: 'INGRESO' | 'GASTO';
  fecha: string;
  anio: number;
  inmuebleId: string;
  inmuebleLabel: string;
  concepto: string;
  subtitulo: string;
  categoriaLabel: string;
  categoriaGasto?: CategoriaGasto;
  importe: number;
  pagado: boolean;
  estadoLabel: string;
  gastoOriginal?: Gasto;
  cobroOriginal?: CobroPeriodo;
}

export const IngresosYGastosSection: React.FC<IngresosYGastosSectionProps> = ({
  contratos,
  cobros,
  gastos,
  recurrentes,
  prestamos,
  inmuebles,
  propietarios = [],
  currentUser,
  vistaInicial = 'movimientos',
  abrirNuevoAlEntrar = 0,
  onConsumedAbrirNuevo,
  onSaveContrato,
  puedeEditarContrato,
  onSaveGasto,
  onDeleteGasto,
  onSaveRecurrente,
  onDeleteRecurrente,
  onSavePrestamo,
  onDeletePrestamo,
  onUpdateInmueble,
  onNavigateToInmueble,
}) => {
  const esProfesional = currentUser?.tipoPerfil === 'PROFESIONAL';
  const [vista, setVista] = useState<VistaIngresosGastos>(
    esProfesional ? 'cobros' : vistaInicial
  );

  useEffect(() => {
    if (esProfesional) {
      setVista('cobros');
    } else {
      setVista(vistaInicial);
    }
  }, [vistaInicial, esProfesional]);

  const anioActual = new Date().getFullYear();
  const aniosDisponibles = useMemo(() => {
    const setAnios = new Set<number>();
    for (let y = anioActual; y >= anioActual - 5; y--) {
      setAnios.add(y);
    }
    for (const cb of cobros) {
      if (cb.anio && Number.isFinite(cb.anio)) setAnios.add(cb.anio);
    }
    for (const g of gastos) {
      if (g.ejercicioFiscal && Number.isFinite(g.ejercicioFiscal)) setAnios.add(g.ejercicioFiscal);
      else if (g.periodoMesAnio) {
        const y = parseInt(g.periodoMesAnio.slice(0, 4), 10);
        if (Number.isFinite(y)) setAnios.add(y);
      } else if (g.fechaDevengo) {
        const y = new Date(g.fechaDevengo).getFullYear();
        if (Number.isFinite(y)) setAnios.add(y);
      } else if (g.fechaPago) {
        const y = new Date(g.fechaPago).getFullYear();
        if (Number.isFinite(y)) setAnios.add(y);
      }
    }
    return Array.from(setAnios).sort((a, b) => b - a);
  }, [anioActual, cobros, gastos]);

  // Filtros de la vista unificada «Ingresos y Gastos»
  const [filtroInmueble, setFiltroInmueble] = useState<string>('TODOS');
  const [filtroAnio, setFiltroAnio] = useState<number | 'TODOS'>(anioActual);
  const [filtroClase, setFiltroClase] = useState<'TODOS' | 'INGRESO' | 'GASTO'>('TODOS');
  const [filtroCategoria, setFiltroCategoria] = useState<string>('TODAS');
  const [busqueda, setBusqueda] = useState<string>('');

  // Modal unificado «Añadir gasto o ingreso»
  const [showMovimientoModal, setShowMovimientoModal] = useState<boolean>(false);
  const [tipoNuevoMovimiento, setTipoNuevoMovimiento] = useState<'GASTO' | 'INGRESO'>('GASTO');
  const [gastoEditando, setGastoEditando] = useState<Gasto | null>(null);
  const [cobroEditando, setCobroEditando] = useState<CobroPeriodo | null>(null);
  const [movimientoAEliminar, setMovimientoAEliminar] = useState<MovimientoUnificado | null>(null);
  const [eliminandoMovimiento, setEliminandoMovimiento] = useState<boolean>(false);
  const [errorEliminacion, setErrorEliminacion] = useState<string | null>(null);

  // Estado formulario rápido de ingreso
  const [ingInmuebleId, setIngInmuebleId] = useState<string>('');
  const [ingContratoId, setIngContratoId] = useState<string>('');
  const [ingMes, setIngMes] = useState<number>(new Date().getMonth() + 1);
  const [ingAnio, setIngAnio] = useState<number>(anioActual);
  const [ingImporte, setIngImporte] = useState<string>('');
  const [ingEstado, setIngEstado] = useState<EstadoCobroAlquiler>('RECIBIDO');
  const [ingFechaPago, setIngFechaPago] = useState<string>(new Date().toISOString().split('T')[0]);
  const [ingMetodoPago, setIngMetodoPago] = useState<
    'transferencia' | 'domiciliacion' | 'bizum' | 'efectivo' | 'otro'
  >('transferencia');
  const [ingNotas, setIngNotas] = useState<string>('');
  const [ingGuardando, setIngGuardando] = useState<boolean>(false);
  const [ingError, setIngError] = useState<string | null>(null);
  const [modalGestionContrato, setModalGestionContrato] = useState<{
    modo: ModoGestionContrato;
    contrato?: ContratoFormalizacion;
  } | null>(null);
  const [selectorContratoModo, setSelectorContratoModo] = useState<
    'ACTUALIZAR_RENTA' | 'BAJA_REEMPLAZO' | null
  >(null);

  const contratosActivos = useMemo(
    () =>
      contratos.filter(
        (c) =>
          c.esVigente !== false &&
          c.estado !== 'FINALIZADO' &&
          c.estado !== 'RESCINDIDO' &&
          c.estado !== 'CANCELADO'
      ),
    [contratos]
  );

  const abrirGestionContrato = (modo: ModoGestionContrato) => {
    if (modo === 'HISTORICO') {
      setModalGestionContrato({ modo: 'HISTORICO' });
      return;
    }
    const candidatos =
      filtroInmueble !== 'TODOS'
        ? contratosActivos.filter((c) => c.inmuebleId === filtroInmueble)
        : contratosActivos;
    if (candidatos.length === 1) {
      setModalGestionContrato({ modo, contrato: candidatos[0] });
    } else if (candidatos.length > 1) {
      setSelectorContratoModo(modo);
    } else if (contratosActivos.length === 1) {
      setModalGestionContrato({ modo, contrato: contratosActivos[0] });
    } else if (contratosActivos.length > 1) {
      setSelectorContratoModo(modo);
    }
  };

  const inmueblesMap = useMemo(() => {
    const m = new Map<string, Inmueble>();
    for (const inm of inmuebles) m.set(inm.id, inm);
    return m;
  }, [inmuebles]);

  const abrirNuevoMovimiento = (tipo: 'GASTO' | 'INGRESO' = 'GASTO') => {
    setGastoEditando(null);
    setCobroEditando(null);
    setTipoNuevoMovimiento(tipo);
    const defaultInm =
      filtroInmueble !== 'TODOS' ? filtroInmueble : inmuebles[0]?.id || '';
    setIngInmuebleId(defaultInm);
    const cs = contratos.filter((c) => c.inmuebleId === defaultInm);
    const activo = cs.find((c) => c.estado === 'FORMALIZADO_ACTIVO' || c.esVigente) || cs[0];
    setIngContratoId(activo?.id || '');
    setIngImporte(activo ? String(activo.rentaMensual || '') : '');
    setIngMes(new Date().getMonth() + 1);
    setIngAnio(filtroAnio === 'TODOS' ? anioActual : filtroAnio);
    setIngEstado('RECIBIDO');
    setIngFechaPago(new Date().toISOString().split('T')[0]);
    setIngMetodoPago('transferencia');
    setIngNotas('');
    setIngError(null);
    setShowMovimientoModal(true);
  };

  useEffect(() => {
    if (abrirNuevoAlEntrar > 0 && !esProfesional) {
      setVista('movimientos');
      abrirNuevoMovimiento('GASTO');
      onConsumedAbrirNuevo?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirNuevoAlEntrar, esProfesional]);

  const abrirEditarIngreso = (cb: CobroPeriodo) => {
    setGastoEditando(null);
    setCobroEditando(cb);
    setTipoNuevoMovimiento('INGRESO');
    setIngInmuebleId(cb.inmuebleId);
    setIngContratoId(cb.contratoId);
    setIngMes(cb.mes);
    setIngAnio(cb.anio);
    const importeEditable = cb.importeRecibido > 0 ? cb.importeRecibido : cb.importePrevisto || 0;
    setIngImporte(String(importeEditable || ''));
    setIngEstado(cb.estado);
    setIngFechaPago(cb.fechaPago || cb.fechaVencimiento || new Date().toISOString().split('T')[0]);
    setIngMetodoPago(cb.metodoPago || 'transferencia');
    setIngNotas(cb.observaciones || '');
    setIngError(null);
    setShowMovimientoModal(true);
  };

  const handleConfirmarEliminacion = async () => {
    if (!movimientoAEliminar) return;
    setEliminandoMovimiento(true);
    setErrorEliminacion(null);
    try {
      if (movimientoAEliminar.clase === 'GASTO' && movimientoAEliminar.gastoOriginal) {
        await onDeleteGasto(movimientoAEliminar.gastoOriginal.id);
      } else if (movimientoAEliminar.clase === 'INGRESO' && movimientoAEliminar.cobroOriginal) {
        const cb = movimientoAEliminar.cobroOriginal;
        const contratoObj = contratos.find((c) => c.id === cb.contratoId);
        if (!contratoObj) {
          throw new Error('No se encontró el contrato vinculado a este ingreso.');
        }
        const ahora = new Date().toISOString();
        const existentes = Array.isArray(contratoObj.registroCobros)
          ? [...contratoObj.registroCobros]
          : [];
        const idx = existentes.findIndex(
          (item) =>
            item.id === cb.id ||
            (item.anio === cb.anio && item.mes === cb.mes && item.estado !== 'ANULADO')
        );
        const anulado: CobroPeriodo = {
          ...cb,
          importePrevisto: 0,
          importeRecibido: 0,
          fechaPago: undefined,
          estado: 'ANULADO',
          observaciones: cb.observaciones
            ? `${cb.observaciones} · Anulado por usuario`
            : 'Ingreso eliminado por el usuario',
          ultimaModificacion: ahora,
          historialCambios: [
            ...(cb.historialCambios || []),
            {
              id: `hc_del_${Date.now()}`,
              fecha: ahora,
              usuarioNombre: currentUser?.nombre || 'Usuario',
              accion: 'ELIMINACION_INGRESO',
              estadoAnterior: cb.estado,
              estadoNuevo: 'ANULADO',
              importeAnterior: cb.importeRecibido || cb.importePrevisto || 0,
              importeNuevo: 0,
              detalles: `Movimiento ${cb.nombreMes} eliminado/anulado manualmente`,
            },
          ],
        };
        if (idx >= 0) {
          existentes[idx] = anulado;
        } else {
          existentes.push(anulado);
        }
        await onSaveContrato({
          ...contratoObj,
          registroCobros: existentes,
          fechaActualizacion: ahora,
        });
      }
      setMovimientoAEliminar(null);
    } catch (e) {
      setErrorEliminacion(e instanceof Error ? e.message : 'No se pudo eliminar el movimiento.');
    } finally {
      setEliminandoMovimiento(false);
    }
  };

  const handleGuardarIngreso = async () => {
    const contratoObj = contratos.find((c) => c.id === ingContratoId);
    if (!contratoObj) {
      setIngError('Selecciona un contrato válido para imputar este ingreso.');
      return;
    }
    const importeNum = parseFloat(ingImporte.replace(',', '.'));
    if (!Number.isFinite(importeNum) || importeNum <= 0) {
      setIngError('Introduce un importe válido mayor que 0.');
      return;
    }
    setIngGuardando(true);
    setIngError(null);
    try {
      const mesPad = String(ingMes).padStart(2, '0');
      const periodo = `${ingAnio}-${mesPad}`;
      const nombreMes = `${MESES_NOMBRES[ingMes - 1]} ${ingAnio}`;
      const ahora = new Date().toISOString();
      const existentes = Array.isArray(contratoObj.registroCobros)
        ? [...contratoObj.registroCobros]
        : [];
      const idx = cobroEditando
        ? existentes.findIndex(
            (cb) => cb.id === cobroEditando.id || (cb.anio === ingAnio && cb.mes === ingMes)
          )
        : existentes.findIndex((cb) => cb.anio === ingAnio && cb.mes === ingMes);
      const fechaVenc = `${periodo}-${String(contratoObj.diaLimitePagoMes || 5).padStart(2, '0')}`;
      const inm = inmueblesMap.get(contratoObj.inmuebleId);
      const pagado =
        ingEstado === 'RECIBIDO' || ingEstado === 'PAGADO' || ingEstado === 'VERIFICADO';
      const registroActual: CobroPeriodo =
        idx >= 0
          ? {
              ...existentes[idx],
              mes: ingMes,
              anio: ingAnio,
              periodoMesAnio: periodo,
              nombreMes,
              importePrevisto: existentes[idx].importePrevisto || importeNum,
              importeRecibido: pagado ? importeNum : 0,
              fechaPago: pagado ? ingFechaPago : undefined,
              estado: ingEstado,
              metodoPago: ingMetodoPago,
              motivoIncidencia: ingEstado === 'INCIDENCIA' ? ingNotas.trim() || existentes[idx].motivoIncidencia : undefined,
              observaciones: ingNotas.trim() || existentes[idx].observaciones,
              registradoPor: currentUser?.nombre,
              registradoPorId: currentUser?.id,
              ultimaModificacion: ahora,
              historialCambios: [
                ...(existentes[idx].historialCambios || []),
                {
                  id: `hc_upd_${Date.now()}`,
                  fecha: ahora,
                  usuarioNombre: currentUser?.nombre || 'Usuario',
                  accion: 'ACTUALIZACION_INGRESO',
                  estadoAnterior: existentes[idx].estado,
                  estadoNuevo: ingEstado,
                  importeAnterior: existentes[idx].importeRecibido,
                  importeNuevo: pagado ? importeNum : 0,
                  detalles: `Actualizado a ${ingEstado} (${importeNum.toFixed(2)} €)`,
                },
              ],
            }
          : {
              id: `cobro_${contratoObj.id}_${ingAnio}_${mesPad}`,
              inmuebleId: contratoObj.inmuebleId,
              contratoId: contratoObj.id,
              habitacionId: contratoObj.habitacionId,
              inquilinoId: contratoObj.candidatoId,
              propietarioId:
                contratoObj.propietarioId ||
                inm?.propietarioId ||
                currentUser?.propietarioId ||
                '',
              inmuebleDireccion: contratoObj.inmuebleDireccion || inm?.direccion,
              inmuebleCiudad: contratoObj.inmuebleCiudad || inm?.ciudad,
              inquilinoNombre: contratoObj.candidatoNombre,
              mes: ingMes,
              anio: ingAnio,
              periodoMesAnio: periodo,
              nombreMes,
              importePrevisto: rentaVigenteEnPeriodo(contratoObj, periodo) || importeNum,
              importeRecibido: pagado ? importeNum : 0,
              fechaVencimiento: fechaVenc,
              fechaPago: pagado ? ingFechaPago : undefined,
              estado: ingEstado,
              metodoPago: ingMetodoPago,
              motivoIncidencia: ingEstado === 'INCIDENCIA' ? ingNotas.trim() || 'Incidencia indicada manualmente' : undefined,
              observaciones: ingNotas.trim() || undefined,
              registradoPor: currentUser?.nombre,
              registradoPorId: currentUser?.id,
              fechaRegistro: ahora,
              ultimaModificacion: ahora,
              historialCambios: [
                {
                  id: `hc_new_${Date.now()}`,
                  fecha: ahora,
                  usuarioNombre: currentUser?.nombre || 'Usuario',
                  accion: 'ALTA_INGRESO',
                  estadoNuevo: ingEstado,
                  importeNuevo: pagado ? importeNum : 0,
                  detalles: `Registrado como ${ingEstado} (${importeNum.toFixed(2)} €)`,
                },
              ],
            };
      if (idx >= 0) {
        existentes[idx] = registroActual;
      } else {
        existentes.push(registroActual);
      }
      await onSaveContrato({
        ...contratoObj,
        registroCobros: existentes,
      });
      setCobroEditando(null);
      setShowMovimientoModal(false);
    } catch (e) {
      setIngError(e instanceof Error ? e.message : 'No se pudo guardar el ingreso.');
    } finally {
      setIngGuardando(false);
    }
  };

  const movimientosUnificados = useMemo<MovimientoUnificado[]>(() => {
    const items: MovimientoUnificado[] = [];
    for (const cb of cobros) {
      if (cb.estado === 'ANULADO') continue;
      const inm = inmueblesMap.get(cb.inmuebleId);
      const pagado = esCobroPagado(cb.estado);
      const importe = pagado
        ? Number(cb.importeRecibido || cb.importePrevisto || 0)
        : Number(cb.importePrevisto || 0);
      const fecha = cb.fechaPago || cb.fechaVencimiento || `${cb.anio}-${String(cb.mes).padStart(2, '0')}-01`;
      items.push({
        id: `ing_${cb.id}`,
        clase: 'INGRESO',
        fecha,
        anio: cb.anio || Number(fecha.slice(0, 4)) || anioActual,
        inmuebleId: cb.inmuebleId,
        inmuebleLabel: inm?.alias || inm?.direccion || cb.inmuebleDireccion || 'Inmueble',
        concepto: `Renta · ${cb.nombreMes || cb.periodoMesAnio}`,
        subtitulo: cb.inquilinoNombre || 'Alquiler',
        categoriaLabel: 'Alquiler',
        importe,
        pagado,
        estadoLabel: pagado
          ? 'Abonado'
          : cb.estado === 'INCIDENCIA'
          ? 'Incidencia'
          : cb.estado === 'RETRASADO'
          ? 'Retrasado'
          : 'Pendiente',
        cobroOriginal: cb,
      });
    }
    for (const g of gastos) {
      if (g.estado === 'ANULADO') continue;
      const inm = inmueblesMap.get(g.inmuebleId);
      const def = categoriaDef(g.categoria);
      const fecha =
        g.fechaDevengo ||
        g.fechaPago ||
        (g.periodoMesAnio ? `${g.periodoMesAnio}-01` : '') ||
        g.createdAt ||
        `${anioActual}-01-01`;
      const anioGasto =
        (g.ejercicioFiscal && Number.isFinite(g.ejercicioFiscal) ? g.ejercicioFiscal : null) ||
        (g.periodoMesAnio ? parseInt(g.periodoMesAnio.slice(0, 4), 10) : null) ||
        Number(fecha.slice(0, 4)) ||
        anioActual;
      const pagado = g.estado === 'PAGADO';
      items.push({
        id: `gas_${g.id}`,
        clase: 'GASTO',
        fecha,
        anio: anioGasto,
        inmuebleId: g.inmuebleId,
        inmuebleLabel: inm?.alias || inm?.direccion || 'Inmueble',
        concepto: g.concepto || def.label,
        subtitulo: g.proveedor || def.label,
        categoriaLabel: def.label,
        categoriaGasto: g.categoria,
        importe: Number(g.importe || 0),
        pagado,
        estadoLabel: ESTADO_GASTO_LABEL[g.estado] || g.estado,
        gastoOriginal: g,
      });
    }
    return items.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  }, [cobros, gastos, inmueblesMap, anioActual]);

  const movimientosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return movimientosUnificados.filter((m) => {
      if (filtroInmueble !== 'TODOS' && m.inmuebleId !== filtroInmueble) return false;
      if (filtroAnio !== 'TODOS' && m.anio !== filtroAnio) return false;
      if (filtroClase !== 'TODOS' && m.clase !== filtroClase) return false;
      if (filtroCategoria !== 'TODAS') {
        if (m.clase !== 'GASTO' || m.categoriaGasto !== filtroCategoria) return false;
      }
      if (q) {
        const hay = `${m.concepto} ${m.subtitulo} ${m.inmuebleLabel} ${m.categoriaLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movimientosUnificados, filtroInmueble, filtroAnio, filtroClase, filtroCategoria, busqueda]);

  const resumen = useMemo(() => {
    let ingresosCobrados = 0;
    let ingresosPendientes = 0;
    let gastosPagados = 0;
    let gastosPendientes = 0;
    for (const m of movimientosFiltrados) {
      if (m.clase === 'INGRESO') {
        if (m.pagado) ingresosCobrados += m.importe;
        else ingresosPendientes += m.importe;
      } else {
        if (m.pagado) gastosPagados += m.importe;
        else gastosPendientes += m.importe;
      }
    }
    return {
      ingresosCobrados,
      ingresosPendientes,
      gastosPagados,
      gastosPendientes,
      balanceNeto: ingresosCobrados - gastosPagados,
    };
  }, [movimientosFiltrados]);

  const pestanas: { id: VistaIngresosGastos; label: string; icon: React.ComponentType<{ className?: string }> }[] = esProfesional
    ? [{ id: 'cobros', label: 'Cobros', icon: Receipt }]
    : [
        { id: 'movimientos', label: 'Ingresos y Gastos', icon: Wallet },
        { id: 'cobros', label: 'Cobros', icon: Receipt },
        { id: 'gastos', label: 'Gastos', icon: TrendingDown },
        { id: 'recurrentes', label: 'Recurrentes', icon: Repeat },
        { id: 'prestamos', label: 'Préstamos', icon: Landmark },
        { id: 'rentabilidad', label: 'Rentabilidad', icon: Calculator },
      ];

  return (
    <div className="space-y-6">
      {/* Cabecera unificada */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-6 h-6 text-blue-600" />
            {esProfesional ? 'Cobros de alquiler' : 'Ingresos y Gastos'}
          </h2>
          <p className="text-sm text-slate-500">
            {esProfesional
              ? 'Seguimiento mensual de alquileres delegados.'
              : 'Cobros de alquiler, gastos (IBI, basuras, seguros, comunidad…), préstamos y rentabilidad en un solo sitio.'}
          </p>
        </div>

        {!esProfesional && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => abrirGestionContrato('HISTORICO')}
              disabled={inmuebles.length === 0}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 disabled:opacity-50 text-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5 text-indigo-600" />
              Contrato anterior
            </button>
            <button
              type="button"
              onClick={() => abrirGestionContrato('ACTUALIZAR_RENTA')}
              disabled={contratosActivos.length === 0}
              title="Subir o actualizar la renta desde una fecha futura sin modificar pagos anteriores"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-50 text-emerald-800 text-xs font-semibold rounded-xl transition cursor-pointer whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Subir renta
            </button>
            <button
              type="button"
              onClick={() => abrirGestionContrato('BAJA_REEMPLAZO')}
              disabled={contratosActivos.length === 0}
              title="Dar de baja al inquilino saliente (conservando pagos para Hacienda) y crear nuevo contrato"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-50 text-amber-800 text-xs font-semibold rounded-xl transition cursor-pointer whitespace-nowrap"
            >
              <UserMinus className="w-3.5 h-3.5" />
              Baja / Cambio
            </button>
            <button
              type="button"
              onClick={() => abrirNuevoMovimiento('GASTO')}
              disabled={inmuebles.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Añadir gasto o ingreso
            </button>
          </div>
        )}
      </div>

      {/* Navegación por pestañas */}
      {pestanas.length > 1 && (
        <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100 border border-slate-200 rounded-2xl">
          {pestanas.map(({ id, label, icon: Icon }) => {
            const activa = vista === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={activa ? 'true' : undefined}
                onClick={() => setVista(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition ${
                  activa
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Vista principal unificada */}
      {vista === 'movimientos' && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 mb-1">
                <span>Ingresos cobrados</span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <p className="text-xl font-bold text-emerald-900">{euro(resumen.ingresosCobrados)}</p>
              {resumen.ingresosPendientes > 0 && (
                <p className="text-[11px] text-emerald-700/80 mt-0.5">
                  Pendiente de cobro: {euro(resumen.ingresosPendientes)}
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200">
              <div className="flex items-center justify-between text-xs font-semibold text-rose-700 mb-1">
                <span>Gastos pagados</span>
                <TrendingDown className="w-4 h-4" />
              </div>
              <p className="text-xl font-bold text-rose-900">{euro(resumen.gastosPagados)}</p>
              {resumen.gastosPendientes > 0 && (
                <p className="text-[11px] text-rose-700/80 mt-0.5">
                  Pendiente de pago: {euro(resumen.gastosPendientes)}
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1">
                <span>Balance neto</span>
                <Wallet className="w-4 h-4" />
              </div>
              <p
                className={`text-xl font-bold ${
                  resumen.balanceNeto >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {euro(resumen.balanceNeto)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {filtroAnio === 'TODOS' ? 'Todos los años' : `Año ${filtroAnio}`}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-700 mb-1">
                <span>Movimientos filtrados</span>
                <Clock className="w-4 h-4" />
              </div>
              <p className="text-xl font-bold text-amber-900">{movimientosFiltrados.length}</p>
              <p className="text-[11px] text-amber-700/80 mt-0.5">
                Pendientes: {euro(resumen.ingresosPendientes + resumen.gastosPendientes)}
              </p>
            </div>
          </div>

          {/* Filtros: Buscador, Inmueble, Año (últimos 5 años), Tipo, Categoría */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar concepto, inquilino…"
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
              />
            </div>

            <select
              aria-label="Filtrar por inmueble"
              value={filtroInmueble}
              onChange={(e) => setFiltroInmueble(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-medium text-slate-700"
            >
              <option value="TODOS">Todos los inmuebles ({inmuebles.length})</option>
              {inmuebles.map((inm) => (
                <option key={inm.id} value={inm.id}>
                  {inm.alias || inm.direccion}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por año"
              value={filtroAnio}
              onChange={(e) =>
                setFiltroAnio(e.target.value === 'TODOS' ? 'TODOS' : Number(e.target.value))
              }
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-medium text-slate-700"
            >
              {aniosDisponibles.map((a) => (
                <option key={a} value={a}>
                  Año {a}
                </option>
              ))}
              <option value="TODOS">Todos los años</option>
            </select>

            <select
              aria-label="Filtrar por tipo de movimiento"
              value={filtroClase}
              onChange={(e) => {
                const v = e.target.value as 'TODOS' | 'INGRESO' | 'GASTO';
                setFiltroClase(v);
                if (v === 'INGRESO') setFiltroCategoria('TODAS');
              }}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-medium text-slate-700"
            >
              <option value="TODOS">Ingresos y gastos</option>
              <option value="INGRESO">Solo ingresos</option>
              <option value="GASTO">Solo gastos</option>
            </select>

            <select
              aria-label="Filtrar por categoría de gasto"
              value={filtroCategoria}
              disabled={filtroClase === 'INGRESO'}
              onChange={(e) => {
                setFiltroCategoria(e.target.value);
                if (e.target.value !== 'TODAS') setFiltroClase('GASTO');
              }}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-medium text-slate-700 disabled:opacity-50"
            >
              <option value="TODAS">Todas las categorías</option>
              {CATEGORIAS_GASTO.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Lista unificada de movimientos */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {movimientosFiltrados.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <LayoutList className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  No hay movimientos para los filtros seleccionados
                </p>
                <p className="text-xs text-slate-500">
                  Cambia de año o inmueble, o añade un nuevo gasto (como un recibo de IBI) o ingreso de alquiler.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {movimientosFiltrados.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 transition"
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                          m.clase === 'INGRESO'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        {m.clase === 'INGRESO' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {m.concepto}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              m.clase === 'INGRESO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {m.categoriaLabel}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              m.pagado
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-orange-100 text-orange-800'
                            }`}
                          >
                            {m.estadoLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {m.inmuebleLabel} · {m.subtitulo} · {formatDate(m.fecha)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 pl-12 sm:pl-0">
                      <span
                        className={`text-sm font-bold tabular-nums mr-1 ${
                          m.clase === 'INGRESO' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {m.clase === 'INGRESO' ? '+' : '-'}
                        {euro(m.importe)}
                      </span>
                      {m.gastoOriginal ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setCobroEditando(null);
                              setGastoEditando(m.gastoOriginal || null);
                              setTipoNuevoMovimiento('GASTO');
                              setShowMovimientoModal(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            title="Editar gasto"
                            aria-label={`Editar gasto ${m.concepto}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorEliminacion(null);
                              setMovimientoAEliminar(m);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                            title="Eliminar gasto"
                            aria-label={`Eliminar gasto ${m.concepto}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      ) : m.cobroOriginal ? (
                        <>
                          <button
                            type="button"
                            onClick={() => abrirEditarIngreso(m.cobroOriginal!)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            title="Editar ingreso"
                            aria-label={`Editar ingreso ${m.concepto}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorEliminacion(null);
                              setMovimientoAEliminar(m);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                            title="Eliminar ingreso"
                            aria-label={`Eliminar ingreso ${m.concepto}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {vista === 'cobros' && (
        <CobrosSection
          contratos={contratos}
          inmuebles={inmuebles}
          propietarios={propietarios}
          currentUser={currentUser}
          onSaveContrato={onSaveContrato}
          puedeEditarContrato={puedeEditarContrato}
          onNavigateToInmueble={onNavigateToInmueble}
        />
      )}

      {(vista === 'gastos' ||
        vista === 'recurrentes' ||
        vista === 'prestamos' ||
        vista === 'rentabilidad') && (
        <GastosSection
          gastos={gastos}
          cobros={cobros}
          recurrentes={recurrentes}
          prestamos={prestamos}
          inmuebles={inmuebles}
          currentUser={currentUser}
          onSaveGasto={onSaveGasto}
          onUpdateInmueble={onUpdateInmueble}
          onDeleteGasto={onDeleteGasto}
          onSaveRecurrente={onSaveRecurrente}
          onDeleteRecurrente={onDeleteRecurrente}
          onSavePrestamo={onSavePrestamo}
          onDeletePrestamo={onDeletePrestamo}
          vistaExterna={vista}
          ocultarCabecera
        />
      )}

      {/* Modal unificado «Añadir gasto o ingreso» */}
      {showMovimientoModal && tipoNuevoMovimiento === 'GASTO' && (
        <GastoModal
          gastoParaEditar={gastoEditando}
          inmuebles={inmuebles}
          inmuebleIdInicial={
            filtroInmueble !== 'TODOS' ? filtroInmueble : inmuebles[0]?.id || ''
          }
          currentUser={currentUser}
          onSave={onSaveGasto}
          onUpdateInmueble={onUpdateInmueble}
          onClose={() => {
            setShowMovimientoModal(false);
            setGastoEditando(null);
          }}
          tituloPersonalizado={!gastoEditando ? 'Añadir gasto o ingreso' : undefined}
          subtituloPersonalizado={
            !gastoEditando
              ? 'Registra un gasto o un ingreso de alquiler para cualquiera de tus viviendas'
              : undefined
          }
          headerSlot={
            !gastoEditando ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <label htmlFor="selector-mov-gasto" className="text-xs font-bold text-slate-700">
                  Tipo de movimiento
                </label>
                <select
                  id="selector-mov-gasto"
                  value={tipoNuevoMovimiento}
                  onChange={(e) => setTipoNuevoMovimiento(e.target.value as 'GASTO' | 'INGRESO')}
                  className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                >
                  <option value="GASTO">Gasto (IBI, basuras, seguros, comunidad…)</option>
                  <option value="INGRESO">Ingreso (renta de alquiler)</option>
                </select>
              </div>
            ) : undefined
          }
        />
      )}

      {showMovimientoModal && tipoNuevoMovimiento === 'INGRESO' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setShowMovimientoModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg my-8 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {cobroEditando ? 'Editar ingreso de alquiler' : 'Añadir gasto o ingreso'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {cobroEditando
                      ? 'Modifica o marca incidencia en el cobro mensual de un contrato'
                      : 'Registra un gasto o un ingreso de alquiler para cualquiera de tus viviendas'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => {
                  setCobroEditando(null);
                  setShowMovimientoModal(false);
                }}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {!cobroEditando && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <label htmlFor="selector-mov-ingreso" className="text-xs font-bold text-slate-700">
                    Tipo de movimiento
                  </label>
                  <select
                    id="selector-mov-ingreso"
                    value={tipoNuevoMovimiento}
                    onChange={(e) => setTipoNuevoMovimiento(e.target.value as 'GASTO' | 'INGRESO')}
                    className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="GASTO">Gasto (IBI, basuras, seguros, comunidad…)</option>
                    <option value="INGRESO">Ingreso (renta de alquiler)</option>
                  </select>
                </div>
              )}

              {ingError && (
                <p className="text-xs p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {ingError}
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Inmueble *</label>
                <select
                  value={ingInmuebleId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setIngInmuebleId(id);
                    const cs = contratos.filter((c) => c.inmuebleId === id);
                    const act = cs.find((c) => c.estado === 'FORMALIZADO_ACTIVO' || c.esVigente) || cs[0];
                    setIngContratoId(act?.id || '');
                    setIngImporte(act ? String(act.rentaMensual || '') : '');
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  {inmuebles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.alias || v.direccion}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Contrato *</label>
                <select
                  value={ingContratoId}
                  onChange={(e) => {
                    setIngContratoId(e.target.value);
                    const ct = contratos.find((c) => c.id === e.target.value);
                    if (ct) {
                      const pKey = `${ingAnio}-${String(ingMes).padStart(2, '0')}`;
                      setIngImporte(String(rentaVigenteEnPeriodo(ct, pKey) || ct.rentaMensual || ''));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  {contratos.filter((c) => c.inmuebleId === ingInmuebleId).length === 0 ? (
                    <option value="">Este inmueble no tiene contratos registrados</option>
                  ) : (
                    contratos
                      .filter((c) => c.inmuebleId === ingInmuebleId)
                      .map((c) => {
                        const esHist =
                          c.esVigente === false ||
                          c.estado === 'FINALIZADO' ||
                          c.estado === 'RESCINDIDO';
                        const rango = esHist
                          ? ` · Histórico${c.fechaInicioContrato ? ` ${c.fechaInicioContrato.slice(0, 7)}` : ''}${c.fechaFinContrato ? `–${c.fechaFinContrato.slice(0, 7)}` : ''}`
                          : '';
                        return (
                          <option key={c.id} value={c.id}>
                            {c.candidatoNombre || 'Inquilino'} · {c.rentaMensual} €/mes (
                            {c.modalidadAlquiler === 'habitaciones' ? 'Habitación' : 'Completo'})
                            {rango}
                          </option>
                        );
                      })
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Mes</label>
                  <select
                    value={ingMes}
                    onChange={(e) => {
                      const nuevoMes = Number(e.target.value);
                      setIngMes(nuevoMes);
                      const ct = contratos.find((c) => c.id === ingContratoId);
                      if (ct) {
                        const pKey = `${ingAnio}-${String(nuevoMes).padStart(2, '0')}`;
                        setIngImporte(String(rentaVigenteEnPeriodo(ct, pKey) || ct.rentaMensual || ''));
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    {MESES_NOMBRES.map((nm, i) => (
                      <option key={nm} value={i + 1}>
                        {nm}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Año</label>
                  <select
                    value={ingAnio}
                    onChange={(e) => {
                      const nuevoAnio = Number(e.target.value);
                      setIngAnio(nuevoAnio);
                      const ct = contratos.find((c) => c.id === ingContratoId);
                      if (ct) {
                        const pKey = `${nuevoAnio}-${String(ingMes).padStart(2, '0')}`;
                        setIngImporte(String(rentaVigenteEnPeriodo(ct, pKey) || ct.rentaMensual || ''));
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    {aniosDisponibles.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Importe (€) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={ingImporte}
                    onChange={(e) => setIngImporte(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Estado</label>
                  <select
                    value={ingEstado}
                    onChange={(e) => setIngEstado(e.target.value as EstadoCobroAlquiler)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="RECIBIDO">Abonado / Recibido</option>
                    <option value="PAGADO">Abonado (histórico)</option>
                    <option value="VERIFICADO">Verificado en banco</option>
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="INCIDENCIA">Incidencia / Impago</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha de cobro
                  </label>
                  <input
                    type="date"
                    value={ingFechaPago}
                    disabled={ingEstado !== 'RECIBIDO' && ingEstado !== 'PAGADO' && ingEstado !== 'VERIFICADO'}
                    onChange={(e) => setIngFechaPago(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Método de pago
                  </label>
                  <select
                    value={ingMetodoPago}
                    onChange={(e) => setIngMetodoPago(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="transferencia">Transferencia</option>
                    <option value="domiciliacion">Domiciliación</option>
                    <option value="bizum">Bizum</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones (opcional)
                </label>
                <input
                  type="text"
                  value={ingNotas}
                  onChange={(e) => setIngNotas(e.target.value)}
                  placeholder="Referencia bancaria, nota…"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMovimientoModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={ingGuardando || !ingContratoId}
                onClick={handleGuardarIngreso}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl shadow-sm transition"
              >
                {ingGuardando ? 'Guardando…' : 'Guardar ingreso'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selector rápido de vivienda/contrato cuando hay varios activos */}
      {selectorContratoModo && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {selectorContratoModo === 'ACTUALIZAR_RENTA'
                  ? 'Selecciona el contrato al que subir la renta'
                  : 'Selecciona el contrato a dar de baja / cambiar'}
              </h3>
              <button
                type="button"
                onClick={() => setSelectorContratoModo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 max-h-80 overflow-y-auto">
              {contratosActivos.map((c) => {
                const inm = inmueblesMap.get(c.inmuebleId);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      const modo = selectorContratoModo;
                      setSelectorContratoModo(null);
                      setModalGestionContrato({ modo, contrato: c });
                    }}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition cursor-pointer"
                  >
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {inm?.alias || inm?.direccion || c.inmuebleDireccion || 'Vivienda'}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {c.candidatoNombre} · {c.rentaMensual} €/mes
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal de contrato anterior / actualización de renta / baja y cambio de inquilino */}
      {modalGestionContrato && (
        <GestionContratoHistoricoModal
          modo={modalGestionContrato.modo}
          abierto={Boolean(modalGestionContrato)}
          onCerrar={() => setModalGestionContrato(null)}
          inmuebles={inmuebles}
          contrato={modalGestionContrato.contrato}
          currentUser={currentUser}
          onGuardarContrato={onSaveContrato}
        />
      )}

      {/* Modal de confirmación in-app para eliminar gasto o anular ingreso */}
      {movimientoAEliminar && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !eliminandoMovimiento && setMovimientoAEliminar(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  {movimientoAEliminar.clase === 'GASTO' ? 'Eliminar gasto' : 'Eliminar ingreso'}
                </h3>
              </div>
              <button
                type="button"
                disabled={eliminandoMovimiento}
                onClick={() => setMovimientoAEliminar(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/60"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700">
              <p>
                ¿Seguro que quieres eliminar{' '}
                <strong className="text-slate-900">{movimientoAEliminar.concepto}</strong> de{' '}
                <strong className="text-slate-900">{movimientoAEliminar.inmuebleLabel}</strong> por{' '}
                <strong className="text-slate-900">{euro(movimientoAEliminar.importe)}</strong>?
              </p>
              {movimientoAEliminar.clase === 'INGRESO' && (
                <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                  Este periodo quedará anulado para que no vuelva a generarse ni conste como deuda ni como ingreso en tu balance o declaración fiscal.
                </p>
              )}
              {errorEliminacion && (
                <p className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {errorEliminacion}
                </p>
              )}
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={eliminandoMovimiento}
                onClick={() => setMovimientoAEliminar(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminandoMovimiento}
                onClick={() => void handleConfirmarEliminacion()}
                className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl shadow-sm transition cursor-pointer"
              >
                {eliminandoMovimiento ? 'Eliminando…' : 'Confirmar eliminación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
