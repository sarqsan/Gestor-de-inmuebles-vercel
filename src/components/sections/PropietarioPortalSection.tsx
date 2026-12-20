import { inmueblesOperativos } from '../../utils/bajaPatrimonialInmueble';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cabecerasIA } from '../../lib/clienteIA';
import {
  Home,
  Wrench,
  FileCheck,
  DollarSign,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  User,
  Plus,
  Pencil,
  X,
  Search,
  Check,
  Copy,
  Mail,
  Phone,
  Building,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  Save,
  Wallet,
  Users,
  Sparkles,
  Loader2,
  Calendar,
} from 'lucide-react';
import {
  UsuarioApp,
  Inmueble,
  Profesional,
  ContratoFormalizacion,
  CobroPeriodo,
  Especialidad,
  Propietario,
  Gasto,
  Incidencia,
  EstadoCobroAlquiler,
  Candidato,
  InvitacionVisita,
  SolicitudSeguroImpago,
  PolizaSeguro,
  SectionType,
} from '../../types';
import { GastoModal } from '../modals/GastoModal';
import { GestionContratoHistoricoModal, ModoGestionContrato } from '../modals/GestionContratoHistoricoModal';
import { detectarPolizasProximasVencer } from '../../utils/segurosEngine';
import { resumirAvisosContrato } from '../../utils/avisosInquilinoEngine';
import { MensajesInquilinosPanel } from '../mensajes/MensajesInquilinosPanel';
import type { CandidatoTitular, MotivoCierreTitularidad, Titularidad } from '../../types';
// N TITULARES: la titularidad es una RELACIÓN PATRIMONIAL (no una cuenta de
// acceso). El alta se persiste de forma ATÓMICA (titularidad + índice
// `inmuebles.titularesIds`) y el CIERRE nunca borra: pasa a histórico.
import {
  cerrarTitularidad,
  guardarTitularidad,
  subscribeTitularidadesEscopo,
} from '../../lib/titularidadesFirestore';
import { puedeLeerTitularidadesDe } from '../../lib/titularidadInmueble';
import { clavesTitularidadesIndexadas } from '../../utils/titularidadesEngine';
import { TitularidadesPanel } from '../titularidades/TitularidadesPanel';
import { buscarTitularesEnServidor } from '../../lib/busquedaTitularesServidor';
import { ejecutarMutacion } from '../../utils/mutacionFirestore';
import type { LiquidacionPropietario } from '../../tesoreria/tipos';
// PORTAL PROPIETARIO — Gastos/Cobros/Incidencias: se reutilizan los MISMOS motores
// puros que las secciones internas (sin lógica paralela): mismos resúmenes,
// mismos filtros, mismas etiquetas y misma puerta de permisos.
import {
  resumenGastos,
  ESTADO_GASTO_LABEL,
  CATEGORIAS_GASTO,
  categoriaDef,
  etiquetaMesAnio,
} from '../../utils/gastosEngine';
import {
  actualizarEstadosVencimiento,
  obtenerTodosCobros,
  calcularResumenCobros,
} from '../../utils/cobrosEngine';
import {
  filtrarIncidencias,
  canAccessIncidencia,
  ESTADOS_INCIDENCIA_LABELS,
  CATEGORIA_INCIDENCIA_LABEL,
  PRIORIDADES_INCIDENCIA_LABELS,
  ORIGEN_INCIDENCIA_LABEL,
} from '../../utils/incidenciasEngine';
// BLOQUE C — Morosidad: el portal del propietario SOLO consume el espejo recortado
// (`morosidad_resumen_propietario`); nunca lee expedientes, comunicaciones internas ni estrategias.
import type { ResumenMorosidadPropietario } from '../../types/morosidad';
import { formatoImporteSepa } from '../../tesoreria/sepaUtils';
import { imprimirLiquidacionPDF } from '../../tesoreria/liquidacionPdf';
import { mensajeDeErrorUsuario } from '../../feedback/mensajes';
import { ejecutarOperacion } from '../../feedback/operaciones';

interface PropietarioPortalSectionProps {
  currentUser: UsuarioApp;
  inmuebles: Inmueble[];
  profesionales: Profesional[];
  contratos: ContratoFormalizacion[];
  especialidades: Especialidad[];
  propietarios: Propietario[];
  /**
   * Titulares que el propietario puede elegir al añadir uno a una vivienda: su ficha + TODAS las
   * fichas de su ámbito (las que él creó), sin tope. Se ofrecen directamente en «Añadir titular»,
   * sin depender de la búsqueda de servidor. Sin esta propiedad solo hay búsqueda de servidor.
   */
  titularesDisponibles?: Propietario[];
  /** BLOQUE B — liquidaciones (ya acotadas por propietario desde el App). */
  liquidaciones?: LiquidacionPropietario[];
  /** BLOQUE C — resumen de morosidad ya recortado (sin datos del inquilino ni de estrategia). */
  resumenMorosidad?: ResumenMorosidadPropietario[];
  /** PORTAL — gastos ya acotados desde App (`scopedGastos`, mismo origen que GastosSection). */
  gastos?: Gasto[];
  /** PORTAL — incidencias ya acotadas desde App (`scopedIncidencias`). Los cobros
      no necesitan prop: derivan de `contratos` con el motor puro, como CobrosSection. */
  incidencias?: Incidencia[];
  candidatos?: Candidato[];
  invitaciones?: InvitacionVisita[];
  solicitudesSeguro?: SolicitudSeguroImpago[];
  polizas?: PolizaSeguro[];
  onNavigateSection?: (section: SectionType) => void;
  onOpenCrearProfesionalModal: (profesional?: Profesional) => void;
  onSaveProfesional: (profesional: Profesional) => Promise<void>;
  onSavePropietario?: (propietario: Propietario) => Promise<void>;
  onSaveGasto?: (gasto: Gasto) => Promise<Gasto | void> | Gasto | void;
  onSaveContrato?: (contrato: ContratoFormalizacion) => Promise<unknown>;
  onUpdateInmueble?: (inmueble: Inmueble) => Promise<void> | void;
  onNavigateToInmueble?: (inmuebleId: string) => void;
  /**
   * AUDITORÍA UX PROPIETARIO (2026-09-29 · FASE 11): alta de vivienda desde el portal.
   * El host la lleva a la sección de inmuebles con la titularidad propia en contexto
   * (misma ruta `propietarioContextoAltaId` que ya existía).
   */
  onCrearInmueble?: () => void;
}

export const PropietarioPortalSection: React.FC<PropietarioPortalSectionProps> = ({
  currentUser,
  inmuebles,
  profesionales,
  contratos,
  especialidades,
  propietarios,
  titularesDisponibles,
  liquidaciones = [],
  resumenMorosidad = [],
  gastos = [],
  incidencias = [],
  candidatos = [],
  invitaciones = [],
  solicitudesSeguro = [],
  polizas = [],
  onNavigateSection,
  onOpenCrearProfesionalModal,
  onSaveProfesional,
  onSavePropietario,
  onSaveGasto,
  onSaveContrato,
  onUpdateInmueble,
  onNavigateToInmueble,
  onCrearInmueble,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<
    | 'viviendas'
    | 'titularidades'
    | 'profesionales'
    | 'contratos'
    | 'liquidaciones'
    | 'morosidad'
    | 'movimientos'
    | 'gastos'
    | 'cobros'
    | 'incidencias'
    | 'mensajes'
    | 'perfil'
  >('viviendas');
  const [mensajesNoLeidos, setMensajesNoLeidos] = useState<number>(0);
  // N TITULARES — titularidades de mis viviendas (F2: índice + claves
  // deterministas; ni `list` global ni `or()`).
  const [titularidades, setTitularidades] = useState<Titularidad[]>([]);
  const [inmuebleTitularidadesId, setInmuebleTitularidadesId] = useState<string | null>(null);
  // BLOQUE C: aislamiento defensivo en profundidad — aunque el prop incoming contuviera
  // otra fila, el propietario solo ve las suyas (la regla de Firestore ya lo garantiza).
  const miMorosidad = (resumenMorosidad || []).filter(
    (r) => !currentUser?.propietarioId || r.propietarioId === currentUser.propietarioId,
  );
  const morosidadConSaldo = miMorosidad.filter((r) => r.saldoPendiente > 0.009);
  const morosidadTotalPendiente = morosidadConSaldo.reduce((sum, r) => sum + Number(r.saldoPendiente || 0), 0);
  // BLOQUE B: detalle de liquidación seleccionado
  const [liqDetalleId, setLiqDetalleId] = useState<string | null>(null);

  const [profesionalTab, setProfesionalTab] = useState<'catalogo' | 'privados'>('catalogo');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEspecialidad, setSelectedEspecialidad] = useState<string>('TODAS');
  const [copiedLinkProfId, setCopiedLinkProfId] = useState<string | null>(null);
  const [formFicha, setFormFicha] = useState<{
    nombre: string;
    nifCif: string;
    telefono: string;
    email: string;
    direccion: string;
    ciudad: string;
    codigoPostal: string;
  } | null>(null);
  const [guardandoFicha, setGuardandoFicha] = useState<boolean>(false);
  const [mensajeFicha, setMensajeFicha] = useState<string | null>(null);

  // PORTAL — filtros unificados y modal de Ingresos y Gastos.
  const anioActualPortal = new Date().getFullYear();
  const [gastoSearch, setGastoSearch] = useState('');
  const [gastoFiltroInmueble, setGastoFiltroInmueble] = useState<string>('TODOS');
  const [gastoFiltroCategoria, setGastoFiltroCategoria] = useState<string>('TODAS');
  const [gastoFiltroEstado, setGastoFiltroEstado] = useState<string>('TODOS');
  const [gastoDetalleId, setGastoDetalleId] = useState<string | null>(null);
  const [movFiltroTipo, setMovFiltroTipo] = useState<'TODOS' | 'GASTO' | 'INGRESO'>('TODOS');
  const [movFiltroAnio, setMovFiltroAnio] = useState<string>(String(anioActualPortal));
  const [cobroSearch, setCobroSearch] = useState('');
  const [cobroFiltroInmueble, setCobroFiltroInmueble] = useState<string>('TODOS');
  const [cobroFiltroEstado, setCobroFiltroEstado] = useState<string>('TODOS');
  const [cobroDetalleId, setCobroDetalleId] = useState<string | null>(null);

  // Modal unificado «Añadir gasto o ingreso».
  const [showMovimientoModal, setShowMovimientoModal] = useState<boolean>(false);
  const [tipoNuevoMovimiento, setTipoNuevoMovimiento] = useState<'GASTO' | 'INGRESO'>('GASTO');
  const [gastoEditando, setGastoEditando] = useState<Gasto | null>(null);
  const [ingInmuebleId, setIngInmuebleId] = useState<string>('');
  const [ingContratoId, setIngContratoId] = useState<string>('');
  const [ingMes, setIngMes] = useState<number>(new Date().getMonth() + 1);
  const [ingAnio, setIngAnio] = useState<number>(anioActualPortal);
  const [ingImporte, setIngImporte] = useState<string>('');
  const [ingFechaPago, setIngFechaPago] = useState<string>(new Date().toISOString().split('T')[0]);
  const [ingEstado, setIngEstado] = useState<'PAGADO' | 'PENDIENTE'>('PAGADO');
  const [ingMetodoPago, setIngMetodoPago] = useState<'transferencia' | 'domiciliacion' | 'bizum' | 'efectivo' | 'otro'>('transferencia');
  const [ingNotas, setIngNotas] = useState<string>('');
  const [ingGuardando, setIngGuardando] = useState<boolean>(false);
  const [ingError, setIngError] = useState<string | null>(null);
  // PORTAL — filtros y detalle de Incidencias (solo lectura; el filtrado lo
  // hace el motor `filtrarIncidencias`, igual que IncidenciasSection).
  const [incSearch, setIncSearch] = useState('');
  const [incFiltroInmueble, setIncFiltroInmueble] = useState<string>('TODOS');
  const [incFiltroCategoria, setIncFiltroCategoria] = useState<string>('TODAS');
  const [incFiltroPrioridad, setIncFiltroPrioridad] = useState<string>('TODAS');
  const [incFiltroEstado, setIncFiltroEstado] = useState<string>('TODOS');
  const [incDetalleId, setIncDetalleId] = useState<string | null>(null);
  const [incAnalizandoId, setIncAnalizandoId] = useState<string | null>(null);
  const [incAnalisisPorId, setIncAnalisisPorId] = useState<Record<string, any>>({});
  const [incErrorAnalisis, setIncErrorAnalisis] = useState<Record<string, string>>({});
  const [modalGestionContrato, setModalGestionContrato] = useState<{
    modo: ModoGestionContrato;
    contrato: ContratoFormalizacion;
  } | null>(null);

  const analizarIncidenciaConIA = async (inc: Incidencia) => {
    setIncAnalizandoId(inc.id);
    setIncErrorAnalisis((prev) => {
      const copy = { ...prev };
      delete copy[inc.id];
      return copy;
    });
    try {
      const contrato = contratos.find((c) => c.id === inc.contratoId || c.inmuebleId === inc.inmuebleId);
      const contratoContexto = contrato
        ? `Modalidad: ${contrato.modalidadAlquiler || 'completo'}. Suministros a cargo de: ${contrato.suministrosCargo || 'no indicado'}. Comunidad a cargo de: ${contrato.gastosComunidadCargo || 'no indicado'}.`
        : '';
      const res = await fetch('/api/analizar-incidencia-ia', {
        method: 'POST',
        headers: await cabecerasIA(),
        body: JSON.stringify({
          titulo: inc.titulo,
          descripcion: inc.descripcion || inc.titulo,
          categoria: inc.categoria,
          prioridad: inc.prioridad,
          inmuebleDireccion: inc.inmuebleDireccion || nombreVivienda(inc.inmuebleId),
          contratoContexto,
          polizas: [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.analisis) {
        setIncErrorAnalisis((prev) => ({
          ...prev,
          [inc.id]: data?.error || 'No se pudo analizar la incidencia con IA en este momento.',
        }));
        return;
      }
      setIncAnalisisPorId((prev) => ({
        ...prev,
        [inc.id]: {
          ...data.analisis,
          origenRespuesta: data.origenRespuesta || 'PROVEEDOR',
        },
      }));
      setIncDetalleId(inc.id);
    } catch {
      setIncErrorAnalisis((prev) => ({
        ...prev,
        [inc.id]: 'Error de conexión con el servicio de IA. Inténtalo de nuevo.',
      }));
    } finally {
      setIncAnalizandoId(null);
    }
  };

  // Security check: Only filter properties that belong to this owner
  const todasMisViviendas = inmuebles.filter((inm) => {
    const pid = currentUser.propietarioId;
    const isOwnerByPropietarioId = !!pid && (inm.propietarioId === pid || inm.propietarioPrincipalId === pid);
    const isOwnerByInmuebleIds = !!currentUser.inmuebleIds && currentUser.inmuebleIds.includes(inm.id);
    // N TITULARES: ser COTITULAR (índice `titularesIds` del inmueble) también
    // da acceso a la vivienda. Así se ven las titularidades creadas por
    // terceros sobre un inmueble propio sin conocer su id de antemano.
    const isCotitular = !!pid && Array.isArray(inm.titularesIds) && inm.titularesIds.includes(pid);
    return isOwnerByPropietarioId || isOwnerByInmuebleIds || isCotitular;
  });

  const misViviendas = inmueblesOperativos(todasMisViviendas);
  const misViviendasIds = todasMisViviendas.map((v) => v.id);

  // Contracts belonging to this owner's properties
  const misContratos = contratos.filter((c) => misViviendasIds.includes(c.inmuebleId));

  // Registered active public professionals
  const profesionalesPublicos = profesionales.filter((p) => p.activo && !p.esPrivado);

  // Private professionals added by this owner
  const misProfesionalesPrivados = profesionales.filter(
    (p) => p.creadoPorPropietarioId === currentUser.id || p.creadoPorPropietarioId === currentUser.propietarioId
  );

  // N TITULARES — suscripción a las titularidades del ámbito del propietario.
  // Se resuelve por el ÍNDICE `titularesIds` de cada vivienda y se leen las
  // claves deterministas una a una (`get`): sin `list` global y sin `or()`.
  //
  // Lecturas ACOTADAS (diagnóstico «Lectura · titularidades: No tienes permisos»):
  //  · sólo viviendas cuyas titularidades sirven las Rules a este usuario
  //    (titular canónico o cotitular indexado); la mera autorización por
  //    `inmuebleIds` no las concede;
  //  · sólo claves que el índice declara: nunca se sondea un documento que puede
  //    no existir (inmuebles sin titularidades todavía), porque su `get` se
  //    deniega por regla. Es una lectura innecesaria que se elimina; no se
  //    amplían permisos ni se silencia el error.
  // La suscripción depende de las CLAVES (no sólo de los ids de vivienda): al
  // añadir un titular cambia el índice y hay que escuchar su nueva clave.
  const pidTitularidades = currentUser?.propietarioId;
  const viviendasConTitularidades = todasMisViviendas.filter((inm) =>
    puedeLeerTitularidadesDe(inm, pidTitularidades),
  );
  const viviendasConTitularidadesRef = useRef(viviendasConTitularidades);
  viviendasConTitularidadesRef.current = viviendasConTitularidades;
  const clavesTitularidades = clavesTitularidadesIndexadas(viviendasConTitularidades)
    .map((c) => c.clave)
    .join('|');
  useEffect(() => {
    if (!clavesTitularidades) {
      setTitularidades([]);
      return;
    }
    return subscribeTitularidadesEscopo({ inmuebles: viviendasConTitularidadesRef.current }, setTitularidades);
  }, [clavesTitularidades]);

  const nombresPropietarios = useMemo(() => {
    const mapa: Record<string, string> = {};
    for (const p of propietarios || []) if (p?.id) mapa[p.id] = p.nombre;
    for (const p of titularesDisponibles || []) if (p?.id) mapa[p.id] = p.nombre;
    return mapa;
  }, [propietarios, titularesDisponibles]);

  // Candidatos que se eligen directamente al añadir un titular (los del ámbito del propietario).
  const candidatosLocalesTitulares = useMemo(
    () => (titularesDisponibles || []).filter((p) => p?.id).map((p) => ({ id: p.id, nombre: p.nombre })),
    [titularesDisponibles],
  );

  const inmuebleTitularidades =
    misViviendas.find((v) => v.id === inmuebleTitularidadesId) || misViviendas[0] || null;

  // Gestiona las titularidades quien es titular CANÓNICO del inmueble
  // (las reglas no conceden escritura al mero cotitular ni al gestor).
  const puedeGestionarTitularidades = (inm: Inmueble | null): boolean => {
    const pid = currentUser?.propietarioId;
    if (!inm || !pid) return false;
    return inm.propietarioId === pid || inm.propietarioPrincipalId === pid;
  };

  /** Búsqueda de titulares en SERVIDOR (F3): el cliente no tiene credenciales. */
  const handleBuscarTitulares = useCallback(
    (inmuebleId: string, termino: string): Promise<CandidatoTitular[]> =>
      buscarTitularesEnServidor(inmuebleId, termino),
    [],
  );

  // Alta de titular: la confirmación visual la emite `ejecutarMutacion` SÓLO
  // si la persistencia confirmó (contrato booleano + veredicto de la capa de
  // datos). Crear titularidad NO crea ninguna cuenta de acceso.
  const handleAnadirTitular = useCallback(
    async (inmuebleId: string, propietarioId: string, porcentaje: number | null) => {
      const existente = titularidades.find(
        (t) => t.inmuebleId === inmuebleId && t.propietarioId === propietarioId,
      );
      await ejecutarMutacion({
        accion: () =>
          guardarTitularidad({
            inmuebleId,
            propietarioId,
            propietarioNombre: nombresPropietarios[propietarioId],
            porcentaje,
            fechaInicio: existente?.fechaInicio,
            actor: { id: currentUser?.id, nombre: currentUser?.nombre },
          }),
        mensajeExito: 'Titular añadido correctamente.',
        mensajeError: 'No se ha podido añadir el titular.',
        origenesDatos: ['titularidades'],
      });
    },
    [currentUser?.id, currentUser?.nombre, nombresPropietarios, titularidades],
  );

  // Cierre de titularidad: NUNCA borra. Registra fecha, motivo y detalle y
  // deja la titularidad consultable en el histórico patrimonial.
  const handleCerrarTitularidad = useCallback(
    async (titularidadId: string, motivo: MotivoCierreTitularidad, detalle?: string) => {
      const titularidad = titularidades.find((t) => t.id === titularidadId);
      if (!titularidad) return;
      await ejecutarMutacion({
        accion: () =>
          cerrarTitularidad({
            titularidad,
            motivo,
            detalle,
            actor: { id: currentUser?.id, nombre: currentUser?.nombre },
          }),
        mensajeExito: 'Titularidad cerrada. Sigue disponible en el histórico patrimonial.',
        mensajeError: 'No se ha podido cerrar la titularidad.',
        origenesDatos: ['titularidades'],
      });
    },
    [currentUser?.id, currentUser?.nombre, titularidades],
  );

  // Associated Propietario record
  const miFichaPropietario = propietarios.find((p) => p.id === currentUser.propietarioId);

  // BLOQUE B: liquidaciones del propietario (aislamiento estricto por propietarioId)
  const misLiquidaciones = liquidaciones
    .filter((l) => l.propietarioId && l.propietarioId === currentUser.propietarioId && l.estado !== 'ANULADA' && l.estado !== 'REVERSADA')
    .sort((a, b) => (a.periodo < b.periodo ? 1 : -1));
  const liqDetalle = misLiquidaciones.find((l) => l.id === liqDetalleId) || null;

  // PORTAL — GASTOS: mismo origen que GastosSection + filtro defensivo en
  // profundidad (propietarioId propio o inmueble de mi cartera).
  const misGastos = (gastos || [])
    .filter(
      (g) =>
        (!!currentUser?.propietarioId && g.propietarioId === currentUser.propietarioId) ||
        misViviendasIds.includes(g.inmuebleId),
    )
    .sort((a, b) =>
      (b.fechaDevengo || b.periodoMesAnio || b.createdAt || '').localeCompare(
        a.fechaDevengo || a.periodoMesAnio || a.createdAt || '',
      ),
    );
  const anioDeGasto = (g: Gasto): number | null => {
    if (g.ejercicioFiscal && Number.isFinite(g.ejercicioFiscal)) return g.ejercicioFiscal;
    if (g.periodoMesAnio) {
      const y = parseInt(g.periodoMesAnio.split('-')[0], 10);
      if (Number.isFinite(y)) return y;
    }
    if (g.fechaDevengo) {
      const y = new Date(g.fechaDevengo).getFullYear();
      if (Number.isFinite(y)) return y;
    }
    if (g.fechaPago) {
      const y = new Date(g.fechaPago).getFullYear();
      if (Number.isFinite(y)) return y;
    }
    return null;
  };

  // Años disponibles: siempre año actual + los 5 años anteriores, más cualquier otro presente en gastos o cobros.
  const aniosDisponiblesMov = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i <= 5; i++) set.add(anioActualPortal - i);
    for (const g of misGastos) {
      const y = anioDeGasto(g);
      if (y) set.add(y);
    }
    for (const ctr of misContratos) {
      for (const cb of ctr.registroCobros || []) {
        if (cb.estado !== 'ANULADO' && typeof cb.anio === 'number' && Number.isFinite(cb.anio)) {
          set.add(cb.anio);
        }
      }
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [misGastos, misContratos, anioActualPortal]);

  const resumenMisGastos = resumenGastos(misGastos);
  const gastosFiltrados = misGastos.filter((g) => {
    if (gastoFiltroInmueble !== 'TODOS' && g.inmuebleId !== gastoFiltroInmueble) return false;
    if (movFiltroAnio !== 'TODOS' && anioDeGasto(g) !== Number(movFiltroAnio)) return false;
    if (gastoFiltroCategoria !== 'TODAS' && g.categoria !== gastoFiltroCategoria) return false;
    if (gastoFiltroEstado !== 'TODOS' && g.estado !== gastoFiltroEstado) return false;
    const q = gastoSearch.trim().toLowerCase();
    if (q) {
      const hay = `${g.concepto || ''} ${g.proveedor || ''} ${g.notas || ''} ${categoriaDef(g.categoria).label}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const gastoDetalle = misGastos.find((g) => g.id === gastoDetalleId) || null;

  // PORTAL — COBROS: derivación IDÉNTICA a CobrosSection (mismo motor, mismo
  // orden: primero `actualizarEstadosVencimiento` por contrato, después
  // `obtenerTodosCobros`). La fuente (`misContratos`) ya viene acotada.
  const misCobros = obtenerTodosCobros(
    misContratos.map((c) => actualizarEstadosVencimiento(c).contratoActualizado),
  ).sort((a, b) => b.anio - a.anio || b.mes - a.mes);
  const resumenMisCobros = calcularResumenCobros(misCobros);
  const cobrosFiltrados = misCobros.filter((c) => {
    if (gastoFiltroInmueble !== 'TODOS' && c.inmuebleId !== gastoFiltroInmueble) return false;
    if (movFiltroAnio !== 'TODOS' && c.anio !== Number(movFiltroAnio)) return false;
    if (cobroFiltroInmueble !== 'TODOS' && c.inmuebleId !== cobroFiltroInmueble) return false;
    if (cobroFiltroEstado !== 'TODOS' && c.estado !== cobroFiltroEstado) return false;
    const q = gastoSearch.trim().toLowerCase();
    if (q) {
      const hay = `${c.nombreMes || ''} ${c.inmuebleDireccion || ''} ${c.inquilinoNombre || ''} ${c.observaciones || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const cobroDetalle = misCobros.find((c) => c.id === cobroDetalleId) || null;
  const cobrosAtencion = resumenMisCobros.countPendientes + resumenMisCobros.countRetrasados + resumenMisCobros.countIncidencias;

  // Resumen filtrado para la vista unificada «Ingresos y Gastos».
  const resumenMovGastosFiltrados = resumenGastos(gastosFiltrados.filter((g) => g.aCargoDe === 'arrendador'));
  const resumenMovCobrosFiltrados = calcularResumenCobros(cobrosFiltrados);
  const balanceNetoFiltrado = resumenMovCobrosFiltrados.totalRecibido - resumenMovGastosFiltrados.salidaCajaPagada;

  type MovimientoUnificado =
    | { kind: 'GASTO'; id: string; fechaOrden: string; gasto: Gasto }
    | { kind: 'INGRESO'; id: string; fechaOrden: string; cobro: CobroPeriodo };

  const movimientosUnificados: MovimientoUnificado[] = [
    ...(movFiltroTipo !== 'INGRESO'
      ? gastosFiltrados.map((g) => ({
          kind: 'GASTO' as const,
          id: `g:${g.id}`,
          fechaOrden: g.fechaDevengo || g.fechaPago || (g.periodoMesAnio ? `${g.periodoMesAnio}-01` : g.createdAt || ''),
          gasto: g,
        }))
      : []),
    ...(movFiltroTipo !== 'GASTO'
      ? cobrosFiltrados.map((c) => ({
          kind: 'INGRESO' as const,
          id: `c:${c.id}`,
          fechaOrden: c.fechaPago || c.fechaVencimiento || `${c.anio}-${String(c.mes).padStart(2, '0')}-01`,
          cobro: c,
        }))
      : []),
  ].sort((a, b) => b.fechaOrden.localeCompare(a.fechaOrden));

  const NOMBRES_MESES_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];

  const abrirNuevoMovimiento = (tipoInicial: 'GASTO' | 'INGRESO' = 'GASTO') => {
    setGastoEditando(null);
    setTipoNuevoMovimiento(tipoInicial);
    const defaultInmId = gastoFiltroInmueble !== 'TODOS' ? gastoFiltroInmueble : misViviendas[0]?.id || '';
    setIngInmuebleId(defaultInmId);
    const contratosInm = misContratos.filter((c) => c.inmuebleId === defaultInmId);
    const contratoActivo = contratosInm.find((c) => c.estado === 'FORMALIZADO_ACTIVO' || c.esVigente) || contratosInm[0];
    setIngContratoId(contratoActivo?.id || '');
    setIngImporte(contratoActivo ? String(contratoActivo.rentaMensual || '') : '');
    setIngMes(new Date().getMonth() + 1);
    setIngAnio(movFiltroAnio !== 'TODOS' ? Number(movFiltroAnio) : anioActualPortal);
    setIngFechaPago(new Date().toISOString().split('T')[0]);
    setIngEstado('PAGADO');
    setIngMetodoPago('transferencia');
    setIngNotas('');
    setIngError(null);
    setShowMovimientoModal(true);
  };

  const handleGuardarIngresoRapido = async () => {
    if (!onSaveContrato) {
      setIngError('No se puede guardar el ingreso en este momento.');
      return;
    }
    const contratoObj = misContratos.find((c) => c.id === ingContratoId);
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
      const nombreMes = `${NOMBRES_MESES_ES[ingMes - 1]} ${ingAnio}`;
      const ahora = new Date().toISOString();
      const existentes = Array.isArray(contratoObj.registroCobros) ? [...contratoObj.registroCobros] : [];
      const idx = existentes.findIndex((cb) => cb.anio === ingAnio && cb.mes === ingMes);
      const fechaVenc = `${periodo}-${String(contratoObj.diaLimitePagoMes || 5).padStart(2, '0')}`;
      const inm = misViviendas.find((v) => v.id === contratoObj.inmuebleId);
      const registroActual: CobroPeriodo = idx >= 0
        ? {
            ...existentes[idx],
            importePrevisto: existentes[idx].importePrevisto || importeNum,
            importeRecibido: ingEstado === 'PAGADO' ? importeNum : 0,
            fechaPago: ingEstado === 'PAGADO' ? ingFechaPago : undefined,
            estado: ingEstado,
            metodoPago: ingMetodoPago,
            observaciones: ingNotas.trim() || existentes[idx].observaciones,
            registradoPor: currentUser.nombre,
            registradoPorId: currentUser.id,
            ultimaModificacion: ahora,
            historialCambios: [
              ...(existentes[idx].historialCambios || []),
              {
                fecha: ahora,
                usuarioNombre: currentUser.nombre,
                accion: 'ACTUALIZACION_INGRESO',
                detalles: `Actualizado a ${ingEstado} (${importeNum.toFixed(2)} €)`,
              },
            ],
          }
        : {
            id: `cobro_${contratoObj.id}_${ingAnio}_${ingMes}`,
            inmuebleId: contratoObj.inmuebleId,
            contratoId: contratoObj.id,
            habitacionId: contratoObj.habitacionId,
            inquilinoId: contratoObj.candidatoId,
            propietarioId: contratoObj.propietarioId || inm?.propietarioId || currentUser.propietarioId || '',
            inmuebleDireccion: contratoObj.inmuebleDireccion || inm?.direccion,
            inmuebleCiudad: contratoObj.inmuebleCiudad || inm?.ciudad,
            inquilinoNombre: contratoObj.candidatoNombre,
            mes: ingMes,
            anio: ingAnio,
            periodoMesAnio: periodo,
            nombreMes,
            importePrevisto: importeNum,
            importeRecibido: ingEstado === 'PAGADO' ? importeNum : 0,
            fechaVencimiento: fechaVenc,
            fechaPago: ingEstado === 'PAGADO' ? ingFechaPago : undefined,
            estado: ingEstado,
            metodoPago: ingMetodoPago,
            observaciones: ingNotas.trim() || undefined,
            registradoPor: currentUser.nombre,
            registradoPorId: currentUser.id,
            fechaRegistro: ahora,
            ultimaModificacion: ahora,
            historialCambios: [
              {
                fecha: ahora,
                usuarioNombre: currentUser.nombre,
                accion: 'ALTA_INGRESO',
                detalles: `Registrado como ${ingEstado} (${importeNum.toFixed(2)} €)`,
              },
            ],
          };

      if (idx >= 0) existentes[idx] = registroActual;
      else existentes.push(registroActual);

      await onSaveContrato({
        ...contratoObj,
        registroCobros: existentes,
        fechaActualizacion: ahora,
      });
      setShowMovimientoModal(false);
    } catch (err: any) {
      setIngError(mensajeDeErrorUsuario(err, 'No se pudo guardar el ingreso.'));
    } finally {
      setIngGuardando(false);
    }
  };

  // PORTAL — INCIDENCIAS: `scopedIncidencias` de App + la MISMA puerta de
  // permisos que la sección interna (`canAccessIncidencia`) + filtro por
  // cartera. Nunca se muestran notas internas ni teléfonos de contacto.
  const misIncidencias = (incidencias || [])
    .filter(
      (x) =>
        canAccessIncidencia(x, currentUser) &&
        ((!!currentUser?.propietarioId && x.propietarioId === currentUser.propietarioId) ||
          misViviendasIds.includes(x.inmuebleId)),
    )
    .sort((a, b) => (b.fechaCreacion || b.createdAt || '').localeCompare(a.fechaCreacion || a.createdAt || ''));
  const incidenciasFiltradas = filtrarIncidencias(
    misIncidencias,
    incSearch,
    incFiltroInmueble,
    incFiltroCategoria,
    incFiltroPrioridad,
    incFiltroEstado,
  );
  const incDetalle = misIncidencias.find((x) => x.id === incDetalleId) || null;
  const incAbiertas = misIncidencias.filter(
    (x) => !['RESUELTA', 'CERRADA', 'CANCELADA', 'RECHAZADA'].includes(x.estado),
  ).length;

  useEffect(() => {
    setFormFicha({
      nombre: miFichaPropietario?.nombre || `${currentUser.nombre} ${currentUser.apellidos || ''}`.trim(),
      nifCif: miFichaPropietario?.nifCif || '',
      telefono: miFichaPropietario?.telefono || currentUser.telefono || '',
      email: miFichaPropietario?.email || currentUser.email || '',
      direccion: miFichaPropietario?.direccion || '',
      ciudad: miFichaPropietario?.ciudad || '',
      codigoPostal: miFichaPropietario?.codigoPostal || '',
    });
  }, [miFichaPropietario, currentUser]);

  const puedeEditarFicha = !!onSavePropietario && !!currentUser.propietarioId;

  const handleGuardarFicha = async () => {
    if (!onSavePropietario || !currentUser.propietarioId || !formFicha) {
      // UX-4 §17: antes la pulsación no producía ninguna respuesta visible.
      setMensajeFicha('No se ha podido guardar: falta la ficha o la sesión no está activa.');
      return;
    }
    setGuardandoFicha(true);
    setMensajeFicha(null);
    try {
      const base: Propietario =
        miFichaPropietario ||
        ({
          id: currentUser.propietarioId,
          nombre: formFicha.nombre,
          nifCif: formFicha.nifCif,
          tipoPropietario: 'persona_fisica',
          telefono: formFicha.telefono,
          email: formFicha.email,
          direccion: formFicha.direccion,
          ciudad: formFicha.ciudad,
          codigoPostal: formFicha.codigoPostal,
          cuentasBancarias: [],
          fechaCreacion: new Date().toISOString(),
          fechaActualizacion: new Date().toISOString(),
        } as Propietario);

      const actualizada: Propietario = {
        ...base,
        id: currentUser.propietarioId,
        nombre: formFicha.nombre.trim() || base.nombre,
        nifCif: formFicha.nifCif.trim() || base.nifCif,
        telefono: formFicha.telefono.trim() || base.telefono,
        email: formFicha.email.trim() || base.email,
        direccion: formFicha.direccion.trim() || base.direccion,
        ciudad: formFicha.ciudad.trim() || base.ciudad,
        codigoPostal: formFicha.codigoPostal.trim() || base.codigoPostal,
        fechaActualizacion: new Date().toISOString(),
      };

      // UX-3 §6: el mensaje de éxito sólo aparece si la persistencia lo confirma.
      await ejecutarOperacion({
        accion: () => onSavePropietario(actualizada),
        mensajeExito: 'Ficha fiscal guardada correctamente.',
        mensajeError: 'No se ha podido guardar la ficha fiscal.',
        origenesDatos: ['propietarios'],
        onExito: () => {
          setMensajeFicha('Ficha fiscal guardada correctamente.');
          setTimeout(() => setMensajeFicha(null), 3000);
        },
        onFallo: () => setMensajeFicha('No se ha podido guardar la ficha fiscal. Revisa los campos.'),
      });
    } finally {
      setGuardandoFicha(false);
    }
  };

  const handleCopyInvitacion = (prof: Profesional) => {
    const token = prof.tokenInvitacion || `inv_${prof.id}`;
    const url = `${window.location.origin}?registro=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedLinkProfId(prof.id);
    setTimeout(() => setCopiedLinkProfId(null), 2500);
  };

  const handleToggleViviendaAsignada = async (prof: Profesional, inmuebleId: string) => {
    const current = prof.inmuebleIdsAsignados || [];
    let updated: string[];
    if (current.includes(inmuebleId)) {
      updated = current.filter((id) => id !== inmuebleId);
    } else {
      updated = [...current, inmuebleId];
    }
    await onSaveProfesional({
      ...prof,
      inmuebleIdsAsignados: updated,
    });
  };

  // PORTAL — helpers de presentación (la semántica vive en los motores).
  const nombreVivienda = (inmuebleId?: string): string => {
    const v = (inmuebles || []).find((i) => i.id === inmuebleId);
    return v?.alias || v?.direccion || 'Vivienda';
  };
  // Insignia de estado de cobro (mismos colores que CobrosSection; incluye el
  // valor heredado 'INCIDENCIA' que el motor aún contempla).
  const badgeCobroClass = (estado: EstadoCobroAlquiler | string): string =>
    (
      {
        RECIBIDO: 'bg-emerald-100 text-emerald-800',
        VERIFICADO: 'bg-blue-100 text-blue-800',
        PAGADO: 'bg-emerald-100 text-emerald-800',
        PAGADO_PARCIAL: 'bg-amber-100 text-amber-800',
        PENDIENTE: 'bg-slate-100 text-slate-700',
        RETRASADO: 'bg-rose-100 text-rose-800',
        IMPAGADO: 'bg-rose-100 text-rose-800',
        RECLAMADO: 'bg-orange-100 text-orange-800',
        DEVUELTO: 'bg-rose-100 text-rose-800',
        ANULADO: 'bg-slate-100 text-slate-500',
        INCIDENCIA: 'bg-amber-100 text-amber-800',
      } as Record<string, string>
    )[estado] || 'bg-slate-100 text-slate-700';
  const etiquetaCobro = (estado: string): string =>
    estado.charAt(0) + estado.slice(1).toLowerCase().replace(/_/g, ' ');
  const badgeGastoClass = (estado: string): string =>
    estado === 'PAGADO'
      ? 'bg-emerald-100 text-emerald-800'
      : estado === 'PENDIENTE'
        ? 'bg-amber-100 text-amber-800'
        : estado === 'EN_REVISION'
          ? 'bg-blue-100 text-blue-800'
          : 'bg-slate-100 text-slate-500';

  return (
    <div id="propietario-portal-section" className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
            <Home className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h1 className="text-xl font-bold text-slate-900 leading-tight">
                Portal del Propietario
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 rounded-md">
                PROPIETARIO
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Hola, <span className="font-semibold text-slate-800">{currentUser.nombre}</span>. Gestiona todo el ciclo de tus viviendas: candidatos, visitas, seguros, contratos, gastos e impuestos.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <div className="text-right hidden sm:block">
            <div className="text-xs text-slate-500">Viviendas en cartera</div>
            <div className="text-lg font-bold text-slate-900">{misViviendas.length}</div>
          </div>
        </div>
      </div>

      {/* Aviso destacado de pólizas próximas a vencer */}
      {(() => {
        const alertasPolizas = detectarPolizasProximasVencer(polizas);
        if (alertasPolizas.length === 0) return null;
        const proxima = alertasPolizas[0];
        return (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-amber-950">
                  {alertasPolizas.length === 1
                    ? `1 póliza próxima a vencer (${proxima.aseguradora})`
                    : `${alertasPolizas.length} pólizas próximas a vencer o vencidas`}
                </div>
                <p className="text-[11px] text-amber-900 mt-0.5">
                  Indica el importe de renovación que te piden para ver la subida y comparar alternativas más económicas o más completas con IA.
                </p>
              </div>
            </div>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection('polizas')}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                <span>Revisar y comparar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })()}

      {/* Aviso destacado de inquilinos con pago retrasado o contrato próximo a renovar */}
      {(() => {
        const contratosActivosAviso = (contratos || []).filter(
          (c) => c.estado !== 'CANCELADO' && c.estado !== 'FINALIZADO' && c.estado !== 'RESCINDIDO'
        );
        const retrasados = contratosActivosAviso.filter(
          (c) => resumirAvisosContrato(c).pago.tipo === 'RETRASADO'
        );
        const proximasRenov = contratosActivosAviso.filter(
          (c) => resumirAvisosContrato(c).renovacion !== null
        );
        if (retrasados.length === 0 && proximasRenov.length === 0) return null;
        return (
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-800 shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-indigo-950">
                  Avisos listos para tus inquilinos
                </div>
                <p className="text-[11px] text-indigo-900 mt-0.5">
                  {retrasados.length > 0 && `${retrasados.length} con pago fuera de plazo`}
                  {retrasados.length > 0 && proximasRenov.length > 0 && ' · '}
                  {proximasRenov.length > 0 && `${proximasRenov.length} con revisión/renovación de renta próxima (IRAV / tope legal)`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveSubTab('mensajes')}
              className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <span>Abrir chat y avisar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Accesos directos por ciclo de vida */}
      {onNavigateSection && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
          {[
            {
              label: 'Candidatos',
              valor: String(candidatos.length),
              detalle: 'Filtrar solicitantes',
              section: 'candidatos' as SectionType,
              tone: 'bg-white border-slate-200 hover:border-blue-300 text-slate-900',
            },
            {
              label: 'Visitas',
              valor: String(invitaciones.length),
              detalle: 'Agenda y citas',
              section: 'preseleccionados' as SectionType,
              tone: 'bg-white border-slate-200 hover:border-blue-300 text-slate-900',
            },
            {
              label: 'Seguro impago',
              valor: String(solicitudesSeguro.length),
              detalle: 'Estudio aseguradora',
              section: 'seguro_impago' as SectionType,
              tone: 'bg-white border-slate-200 hover:border-blue-300 text-slate-900',
            },
            {
              label: 'Pólizas',
              valor: String(polizas.length),
              detalle: 'Alertas y comparativa',
              section: 'polizas' as SectionType,
              tone: 'bg-white border-slate-200 hover:border-amber-300 text-slate-900',
            },
            {
              label: 'Incidencias',
              valor: String(incAbiertas),
              detalle: incAbiertas > 0 ? 'Abiertas con IA' : 'Al día',
              section: 'incidencias' as SectionType,
              tone: incAbiertas > 0
                ? 'bg-blue-50/70 border-blue-200 hover:border-blue-400 text-blue-950'
                : 'bg-white border-slate-200 hover:border-blue-300 text-slate-900',
            },
            {
              label: 'IRPF Modelo 100',
              valor: 'Guía',
              detalle: 'Casilla por casilla',
              section: 'fiscal' as SectionType,
              tone: 'bg-indigo-50/70 border-indigo-200 hover:border-indigo-400 text-indigo-950',
            },
          ].map((item) => (
            <button
              key={item.section}
              type="button"
              onClick={() => onNavigateSection(item.section)}
              className={`text-left p-3 rounded-2xl border transition-all cursor-pointer group ${item.tone}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold opacity-75 truncate">{item.label}</span>
                <ArrowRight className="w-3 h-3 opacity-40 group-hover:opacity-90 transition-opacity shrink-0" />
              </div>
              <div className="text-lg font-extrabold mt-0.5 tabular-nums">{item.valor}</div>
              <div className="text-[10px] opacity-70 truncate">{item.detalle}</div>
            </button>
          ))}
        </div>
      )}

      {/* Resumen ejecutivo rápido */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            id: 'viviendas' as const,
            label: 'Viviendas',
            valor: String(misViviendas.length),
            detalle: 'En tu cartera',
            tone: 'border-slate-200 bg-white text-slate-900 hover:border-blue-300',
          },
          {
            id: 'contratos' as const,
            label: 'Contratos',
            valor: String(misContratos.length),
            detalle: 'Activos e histórico',
            tone: 'border-slate-200 bg-white text-slate-900 hover:border-blue-300',
          },
          {
            id: 'movimientos' as const,
            label: 'Ingresos y gastos',
            valor: String(cobrosAtencion),
            detalle: cobrosAtencion > 0 ? 'Cobros pendientes o con incidencia' : 'Todo al día',
            tone:
              cobrosAtencion > 0
                ? 'border-amber-200 bg-amber-50/70 text-amber-900 hover:border-amber-300'
                : 'border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:border-emerald-300',
          },
          {
            id: 'incidencias' as const,
            label: 'Incidencias abiertas',
            valor: String(incAbiertas),
            detalle: incAbiertas > 0 ? 'Requieren seguimiento' : 'Sin averías abiertas',
            tone:
              incAbiertas > 0
                ? 'border-blue-200 bg-blue-50/70 text-blue-900 hover:border-blue-300'
                : 'border-slate-200 bg-white text-slate-900 hover:border-blue-300',
          },
          {
            id: 'morosidad' as const,
            label: 'Saldo impagado',
            valor: `${morosidadTotalPendiente.toLocaleString('es-ES', { maximumFractionDigits: 0 })} €`,
            detalle:
              morosidadConSaldo.length > 0
                ? `${morosidadConSaldo.length} expediente(s) con saldo`
                : 'Sin deuda pendiente',
            tone:
              morosidadConSaldo.length > 0
                ? 'border-rose-200 bg-rose-50/70 text-rose-900 hover:border-rose-300'
                : 'border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:border-emerald-300',
          },
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setActiveSubTab(card.id)}
            className={`text-left p-3.5 rounded-2xl border transition-colors cursor-pointer ${card.tone} ${
              activeSubTab === card.id ? 'ring-2 ring-blue-500/30' : ''
            }`}
          >
            <div className="text-[11px] font-semibold opacity-75">{card.label}</div>
            <div className="text-xl font-extrabold mt-0.5 tabular-nums">{card.valor}</div>
            <div className="text-[11px] opacity-70 mt-0.5 truncate">{card.detalle}</div>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="flex overflow-x-auto border-b border-slate-200 scrollbar-none px-4">
          {[
            { id: 'viviendas', label: 'Mis Viviendas', icon: Home, count: misViviendas.length },
            { id: 'titularidades', label: 'Titulares / Titularidades', icon: Users },
            {
              id: 'profesionales',
              label: 'Mis Profesionales',
              icon: Wrench,
              count: misProfesionalesPrivados.length,
            },
            { id: 'contratos', label: 'Mis Contratos', icon: FileCheck, count: misContratos.length },
            { id: 'liquidaciones', label: 'Mis Liquidaciones', icon: Wallet, count: misLiquidaciones.length },
            { id: 'morosidad', label: 'Morosidad', icon: AlertTriangle, count: morosidadConSaldo.length },
            { id: 'movimientos', label: 'Ingresos y Gastos', icon: TrendingUp, count: misGastos.length + misCobros.length },
            { id: 'incidencias', label: 'Incidencias', icon: AlertTriangle, count: incAbiertas },
            { id: 'mensajes', label: 'Mensajes Inquilinos', icon: Mail, count: mensajesNoLeidos },
            { id: 'perfil', label: 'Mi Perfil', icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`py-3.5 px-4 text-xs font-bold border-b-2 flex items-center space-x-2 whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'border-blue-600 text-blue-700 bg-blue-50/40'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      isActive ? 'bg-blue-200 text-blue-800' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {/* SUBTAB 1: MIS VIVIENDAS */}
          {activeSubTab === 'viviendas' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Viviendas Asignadas a Tu Cuenta ({misViviendas.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Por motivos de privacidad y seguridad, sólo puedes visualizar y operar sobre tus propias propiedades.
                  </p>
                </div>
                {onCrearInmueble && (
                  <button
                    type="button"
                    data-tour="portal-anyadir-vivienda"
                    onClick={onCrearInmueble}
                    title="Dar de alta una vivienda vinculada a tu titularidad"
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Añadir vivienda
                  </button>
                )}
              </div>

              {misViviendas.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-3">
                  <Home className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">
                    No tienes viviendas asignadas todavía
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Puedes dar de alta una vivienda tú mismo (quedará vinculada a tu titularidad) o esperar a que
                    la administración la asigne a tu cuenta.
                  </p>
                  {onCrearInmueble && (
                    <button
                      type="button"
                      onClick={onCrearInmueble}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Dar de alta mi primera vivienda
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {misViviendas.map((inm) => {
                    const assignedProfs = profesionales.filter((p) =>
                      p.inmuebleIdsAsignados?.includes(inm.id)
                    );

                    return (
                      <div
                        key={inm.id}
                        className="rounded-2xl border border-slate-200 bg-white overflow-hidden hover:border-slate-300 transition-all flex flex-col justify-between shadow-xs"
                      >
                        <div className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-50 text-blue-700 rounded-md">
                                {inm.tipoInmueble || 'Vivienda'}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                                  inm.modalidadAlquiler === 'habitaciones'
                                    ? 'bg-purple-50 text-purple-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {inm.modalidadAlquiler === 'habitaciones'
                                  ? 'Por habitaciones'
                                  : 'Vivienda completa'}
                              </span>
                            </div>
                            {/* AUDITORÍA 2026-09-29: se pintaban campos inexistentes en el modelo
                                (`precioRentaMensual`, `superficieConstruida`) → «undefined €/mes».
                                Campos reales: `precio` (con `rentaMensual` como alias) y `superficie`. */}
                            <span className="text-sm font-bold text-slate-900">
                              {Number(inm.precio ?? inm.rentaMensual ?? 0).toLocaleString('es-ES')} €/mes
                            </span>
                          </div>

                          <div>
                            <div className="font-bold text-sm text-slate-900 line-clamp-1">
                              {inm.alias || inm.direccion}
                            </div>
                            <div className="text-xs text-slate-500 line-clamp-1">
                              {inm.direccion}, {inm.ciudad} ({inm.codigoPostal})
                            </div>
                          </div>

                          {/* Titularidad visible también en la tarjeta (quién figura como titular) */}
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">
                              Titular:{' '}
                              <strong className="text-slate-700">
                                {(() => {
                                  const p1 = inm.datosFiscales?.propietarioPrincipal?.nombre;
                                  const p2 = inm.datosFiscales?.tieneSegundoPropietario
                                    ? inm.datosFiscales?.segundoPropietario?.nombre
                                    : undefined;
                                  if (p1 && p2) return `${p1} · ${p2}`;
                                  if (p1) return p1;
                                  if (inm.titularesIds && inm.titularesIds.length > 0) {
                                    const pool = titularesDisponibles || propietarios;
                                    const nombres = inm.titularesIds
                                      .map((id) => pool.find((p) => p.id === id)?.nombre)
                                      .filter((n): n is string => Boolean(n));
                                    if (nombres.length > 0) return nombres.join(' · ');
                                  }
                                  return 'Sin configurar';
                                })()}
                              </strong>
                            </span>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                            <span>{inm.habitaciones || 0} hab · {inm.banos || 0} baños</span>
                            <span>{inm.superficie || 0} m²</span>
                          </div>

                          <div className="text-xs text-slate-500 flex items-center space-x-1">
                            <Wrench className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              {assignedProfs.length === 0
                                ? 'Sin técnicos asignados'
                                : `${assignedProfs.length} técnico(s) asignado(s)`}
                            </span>
                          </div>
                        </div>

                        <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
                          {onNavigateToInmueble && (
                            <button
                              onClick={() => onNavigateToInmueble(inm.id)}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1 cursor-pointer"
                            >
                              <span>Ver detalles de vivienda</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB 1.B: TITULARES / TITULARIDADES (N titulares) */}
          {activeSubTab === 'titularidades' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Titulares y titularidades</h3>
                  <p className="text-xs text-slate-500">
                    Selecciona una vivienda para ver sus titulares actuales, añadir uno nuevo o cerrar una
                    titularidad (el cierre nunca borra: queda en el histórico patrimonial).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onNavigateSection && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection('titulares')}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Añadir / gestionar titulares</span>
                    </button>
                  )}
                  {misViviendas.length > 0 && (
                    <select
                      aria-label="Vivienda"
                      value={inmuebleTitularidades?.id || ''}
                      onChange={(e) => setInmuebleTitularidadesId(e.target.value)}
                      className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white min-w-[220px]"
                    >
                      {misViviendas.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.alias || v.direccion}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {!inmuebleTitularidades ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                  <Users className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">No tienes viviendas asignadas</div>
                  <p className="text-xs text-slate-500">
                    Cuando tengas una vivienda vinculada podrás gestionar aquí sus titulares.
                  </p>
                </div>
              ) : (
                <TitularidadesPanel
                  inmueble={inmuebleTitularidades}
                  titularidades={titularidades}
                  nombresPropietarios={nombresPropietarios}
                  puedeGestionar={puedeGestionarTitularidades(inmuebleTitularidades)}
                  onAnadirTitular={handleAnadirTitular}
                  onCerrarTitularidad={handleCerrarTitularidad}
                  onBuscarTitulares={handleBuscarTitulares}
                  candidatosLocales={candidatosLocalesTitulares}
                />
              )}
            </div>
          )}

          {/* SUBTAB 2: MIS PROFESIONALES */}
          {activeSubTab === 'profesionales' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Profesionales y Servicios de Mantenimiento
                  </h3>
                  <p className="text-xs text-slate-500">
                    Consulta profesionales del catálogo público o añade tus propios operarios privados y asígnalos a tus viviendas.
                  </p>
                </div>

                <button
                  onClick={() => onOpenCrearProfesionalModal()}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center space-x-2 transition-all cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Añadir Profesional Propio</span>
                </button>
              </div>

              {/* Sub-selector: Catálogo Público vs Mis Privados */}
              <div className="flex border-b border-slate-200">
                <button
                  onClick={() => setProfesionalTab('catalogo')}
                  className={`pb-2.5 px-3 text-xs font-bold border-b-2 mr-4 transition-colors cursor-pointer ${
                    profesionalTab === 'catalogo'
                      ? 'border-amber-600 text-amber-700'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  Catálogo de Profesionales ({profesionalesPublicos.length})
                </button>
                <button
                  onClick={() => setProfesionalTab('privados')}
                  className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    profesionalTab === 'privados'
                      ? 'border-amber-600 text-amber-700'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  Mis Profesionales Propios Privados ({misProfesionalesPrivados.length})
                </button>
              </div>

              {/* Search & Filter */}
              <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por nombre, especialidad..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-hidden"
                  />
                </div>

                <div className="flex items-center space-x-2 w-full sm:w-auto">
                  <span className="text-xs text-slate-500 whitespace-nowrap">Especialidad:</span>
                  <select
                    value={selectedEspecialidad}
                    onChange={(e) => setSelectedEspecialidad(e.target.value)}
                    className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                  >
                    <option value="TODAS">Todas las especialidades</option>
                    {especialidades.map((esp) => (
                      <option key={esp.id} value={esp.nombre}>
                        {esp.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* List */}
              {profesionalTab === 'privados' && misProfesionalesPrivados.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                  <Wrench className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">
                    No has añadido profesionales privados todavía
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    ¿Tienes un fontanero o electricista de confianza que aún no usa la plataforma? Añádelo manualmente y envíale un enlace de invitación.
                  </p>
                  <button
                    onClick={() => onOpenCrearProfesionalModal()}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold inline-flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir Profesional Ahora</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(profesionalTab === 'catalogo' ? profesionalesPublicos : misProfesionalesPrivados)
                    .filter((p) => {
                      const matchesSearch =
                        p.nombreComercial.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        p.especialidades.some((e) => e.toLowerCase().includes(searchTerm.toLowerCase()));
                      const matchesEsp =
                        selectedEspecialidad === 'TODAS' ||
                        p.especialidades.includes(selectedEspecialidad);
                      return matchesSearch && matchesEsp;
                    })
                    .map((prof) => {
                      const isCopied = copiedLinkProfId === prof.id;
                      const hasAccount = !!prof.usuarioId;

                      return (
                        <div
                          key={prof.id}
                          className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex flex-col justify-between space-y-4 shadow-xs"
                        >
                          <div>
                            <div className="flex items-start justify-between">
                              <div>
                                <div className="font-bold text-sm text-slate-900">
                                  {prof.nombreComercial}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {prof.tipo} {prof.contactoNombre ? `· Contacto: ${prof.contactoNombre}` : ''}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                                  hasAccount
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {hasAccount ? 'Registrado en Plataforma' : 'Sin Cuenta (Privado)'}
                              </span>
                            </div>

                            <div className="text-xs text-slate-600 space-y-1 mt-2">
                              {prof.email && (
                                <div className="flex items-center space-x-1.5">
                                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{prof.email}</span>
                                </div>
                              )}
                              {prof.telefono && (
                                <div className="flex items-center space-x-1.5">
                                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                                  <span>{prof.telefono}</span>
                                </div>
                              )}
                            </div>

                            {/* Specialties */}
                            <div className="flex flex-wrap gap-1 mt-3">
                              {prof.especialidades.map((esp, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 text-[10px] font-medium bg-amber-50 text-amber-900 border border-amber-200 rounded-md"
                                >
                                  {esp}
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Asignación a mis viviendas */}
                          <div className="pt-3 border-t border-slate-100 space-y-2">
                            <div className="text-xs font-semibold text-slate-800">
                              Asignar a Mis Viviendas:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {misViviendas.map((vivienda) => {
                                const isAssigned = prof.inmuebleIdsAsignados?.includes(vivienda.id);
                                return (
                                  <button
                                    key={vivienda.id}
                                    type="button"
                                    onClick={() => handleToggleViviendaAsignada(prof, vivienda.id)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center space-x-1 ${
                                      isAssigned
                                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                    }`}
                                  >
                                    {isAssigned && <Check className="w-3 h-3" />}
                                    <span>{vivienda.alias || vivienda.direccion}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Acción Invitar si no tiene cuenta */}
                          {!hasAccount && (
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                              <span className="text-[11px] text-slate-500">
                                Invítalo para que active su cuenta y reciba avisos:
                              </span>
                              <button
                                onClick={() => handleCopyInvitacion(prof)}
                                className="px-3 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg flex items-center space-x-1 transition-colors cursor-pointer"
                              >
                                {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                <span>{isCopied ? '¡Enlace Copiado!' : 'Invitar a la Plataforma'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB 3: MIS CONTRATOS */}
          {activeSubTab === 'contratos' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Contratos LAU de Tus Viviendas ({misContratos.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Documentación formalizada, fechas de vigencia y rentas pactadas.
                  </p>
                </div>
                {onSaveContrato && misViviendas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalGestionContrato({ modo: 'HISTORICO' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Añadir contrato anterior</span>
                  </button>
                )}
              </div>

              {misContratos.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                  <FileCheck className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">No hay contratos activos</div>
                  <p className="text-xs text-slate-500">
                    Aún no se ha formalizado ningún contrato de arrendamiento sobre tus viviendas.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {misContratos.map((c) => {
                    const vivienda = inmuebles.find((i) => i.id === c.inmuebleId);
                    const puedeEditarContrato =
                      Boolean(onSaveContrato) &&
                      c.estado !== 'CANCELADO' &&
                      (puedeGestionarTitularidades(vivienda || null) ||
                        Boolean(currentUser?.inmuebleIds?.includes(c.inmuebleId)));
                    const fianzaImporte = c.fianzaLegalImporte ?? (c as { fianzaEuros?: number }).fianzaEuros ?? 0;
                    return (
                      <div
                        key={c.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="font-bold text-sm text-slate-900">
                              {vivienda?.alias || vivienda?.direccion || 'Vivienda en Alquiler'}
                            </div>
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md ${
                                c.modalidadAlquiler === 'habitaciones' ||
                                c.modalidadContractual === 'HABITACION'
                                  ? 'bg-purple-50 text-purple-700'
                                  : 'bg-blue-50 text-blue-700'
                              }`}
                            >
                              {c.modalidadAlquiler === 'habitaciones' ||
                              c.modalidadContractual === 'HABITACION'
                                ? 'Por habitaciones · 0% red. IRPF'
                                : 'Vivienda completa'}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-md shrink-0">
                            {c.estado}
                          </span>
                        </div>

                        <div className="text-xs text-slate-600 space-y-1">
                          <div>Inquilino: <span className="font-semibold">{c.candidatoNombre}</span></div>
                          <div>Renta mensual: <span className="font-semibold">{c.rentaMensual} €/mes</span></div>
                          <div>Fianza legal: {fianzaImporte} €</div>
                          <div>
                            Vigencia:{' '}
                            {c.fechaInicioContrato
                              ? `Desde ${new Date(`${c.fechaInicioContrato}T00:00:00`).toLocaleDateString('es-ES')}`
                              : 'Inicio no indicado'}{' '}
                            {c.fechaFinContrato
                              ? `hasta ${new Date(`${c.fechaFinContrato}T00:00:00`).toLocaleDateString('es-ES')}`
                              : '· En vigor (LAU)'}
                          </div>
                        </div>

                        {puedeEditarContrato && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setModalGestionContrato({ modo: 'EDITAR_FECHAS', contrato: c })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Editar fechas</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB: MIS LIQUIDACIONES (BLOQUE B — 2026-09-20) */}
          {activeSubTab === 'liquidaciones' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Mis Liquidaciones Mensuales ({misLiquidaciones.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Estado de cuenta: ingresos cobrados, deducciones y neto transferido. Solo se liquida lo efectivamente cobrado.
                </p>
              </div>

              {misLiquidaciones.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-1">
                  <DollarSign className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">Aún no tienes liquidaciones</div>
                  <p className="text-xs text-slate-500">
                    La administración genera tu liquidación mensual cuando existen cobros registrados.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {misLiquidaciones.map((l) => (
                    <div key={l.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900">Periodo {l.periodo}</div>
                          <div className="text-[11px] text-slate-500">
                            Bruto {formatoImporteSepa(l.totalBrutoCobrado)} € · Deducciones −{formatoImporteSepa(l.totalDeducciones)} €
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold text-emerald-700 text-base">{formatoImporteSepa(l.netoPropietario)} €</div>
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-md">{l.estado}</span>
                        </div>
                      </div>
                      {(l.fechaPago || l.referenciaBancariaPago) && (
                        <div className="text-[11px] text-slate-600">
                          Pagada el {l.fechaPago}{l.referenciaBancariaPago ? ` · ref. ${l.referenciaBancariaPago}` : ''}
                        </div>
                      )}
                      <div className="flex gap-2 flex-wrap">
                        <button onClick={() => setLiqDetalleId(liqDetalleId === l.id ? null : l.id)} className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold">
                          {liqDetalleId === l.id ? 'Ocultar detalle' : 'Ver detalle'}
                        </button>
                        <button onClick={() => imprimirLiquidacionPDF(l)} className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold">
                          Descargar PDF
                        </button>
                      </div>
                      {liqDetalleId === l.id && liqDetalle && liqDetalle.id === l.id && (
                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                          {liqDetalle.lineas.map((x) => (
                            <div key={x.id} className="flex justify-between gap-2 text-[11px]">
                              <span className="text-slate-600"><span className="font-mono text-[10px] bg-slate-100 px-1 rounded mr-1">{x.naturaleza}</span>{x.concepto}{x.detalle ? ` — ${x.detalle}` : ''}</span>
                              <span className={`font-mono font-bold whitespace-nowrap ${x.importe < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{formatoImporteSepa(x.importe)} €</span>
                            </div>
                          ))}
                          <div className="text-[11px] text-slate-500 pt-1">
                            Cuenta de abono: <span className="font-mono">{liqDetalle.cuentaAbonoIban}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB: MOROSIDAD (BLOQUE C — 2026-09-20). Vista de MÍNIMO PRIVILEGIO:
              solo importe, periodos y estado visible. No hay nombre del inquilino,
              datos de contacto, estrategia de recobro, póliza ni expedientes externos. */}
          {activeSubTab === 'morosidad' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Situación de impagos ({morosidadConSaldo.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Información que la administración tiene registrada sobre contratos con rentas pendientes. El detalle
                  del recobro (llamadas, requerimientos, acuerdos con la aseguradora o acciones legales) lo gestiona
                  la administración y no se publica aquí.
                </p>
              </div>

              {miMorosidad.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-1">
                  <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">Sin incidencias de impago registradas</div>
                  <p className="text-xs text-slate-500">
                    No hay ningún contrato tuyo con rentas vencidas pendientes de cobro.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap gap-x-8 gap-y-2 text-xs">
                    <div>
                      <span className="text-slate-500 block">Pendiente de cobro</span>
                      <span className="font-mono font-bold text-rose-700 text-base">
                        {formatoImporteSepa(morosidadTotalPendiente)} €
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Contratos afectados</span>
                      <span className="font-bold text-slate-800 text-base">{morosidadConSaldo.length}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Periodos impagados</span>
                      <span className="font-bold text-slate-800 text-base">
                        {morosidadConSaldo.reduce((n, r) => n + Number(r.numPeriodosImpagados || 0), 0)}
                      </span>
                    </div>
                  </div>

                  {miMorosidad.map((r) => {
                    const abierta = r.saldoPendiente > 0.009;
                    return (
                      <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                        <div className="flex items-start justify-between flex-wrap gap-2">
                          <div>
                            <div className="font-bold text-sm text-slate-900">{r.inmuebleDireccion || r.inmuebleId}</div>
                            <div className="text-[11px] text-slate-500">
                              Periodos {r.periodoDesde} → {r.periodoHasta} · {r.numPeriodosImpagados} impagado(s) ·{' '}
                              {r.diasRetraso} día(s) de retraso
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`font-mono font-bold text-base ${abierta ? 'text-rose-700' : 'text-emerald-700'}`}>
                              {formatoImporteSepa(r.saldoPendiente)} €
                            </div>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                                abierta ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {r.estadoEtiqueta}
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
                          <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                            <span className="text-slate-500 block">Reclamado</span>
                            <span className="font-mono font-semibold text-slate-800">{formatoImporteSepa(r.importeTotalReclamado)} €</span>
                          </div>
                          <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                            <span className="text-slate-500 block">Cubierto con cobros reales</span>
                            <span className="font-mono font-semibold text-emerald-700">{formatoImporteSepa(r.importeCubierto)} €</span>
                          </div>
                          <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                            <span className="text-slate-500 block">Última actualización</span>
                            <span className="font-semibold text-slate-800">{String(r.ultimaActualizacion).slice(0, 10)}</span>
                          </div>
                        </div>
                        {r.ultimoHechoResumen && (
                          <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                            {r.ultimoHechoResumen}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400">
                          Importes calculados desde los cobros del contrato; si un pago aún no está conciliado puede
                          aparecer pendiente hasta que la administración lo registre.
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB UNIFICADA: INGRESOS Y GASTOS */}
          {(activeSubTab === 'movimientos' || activeSubTab === 'gastos' || activeSubTab === 'cobros') && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Ingresos y Gastos ({movimientosUnificados.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Consulta y registra ingresos de alquiler y gastos (IBI, basuras, comunidad, seguros, mantenimiento…). Al subir un recibo de <strong>IBI</strong> se leen automáticamente los valores catastrales.
                  </p>
                </div>
                {(onSaveGasto || onSaveContrato) && (
                  <button
                    type="button"
                    disabled={misViviendas.length === 0}
                    onClick={() => abrirNuevoMovimiento(onSaveGasto ? 'GASTO' : 'INGRESO')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Añadir gasto o ingreso</span>
                  </button>
                )}
              </div>

              {/* Resumen del filtro actual */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
                  <span className="text-emerald-800/80 block font-semibold">Ingresos cobrados</span>
                  <span className="font-mono font-bold text-emerald-800 text-base">
                    {formatoImporteSepa(resumenMovCobrosFiltrados.totalRecibido)} €
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60">
                  <span className="text-amber-800/80 block font-semibold">Gastos pagados</span>
                  <span className="font-mono font-bold text-amber-800 text-base">
                    {formatoImporteSepa(resumenMovGastosFiltrados.salidaCajaPagada)} €
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-slate-600 block font-semibold">Balance neto</span>
                  <span className={`font-mono font-bold text-base ${balanceNetoFiltrado >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>
                    {formatoImporteSepa(balanceNetoFiltrado)} €
                  </span>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
                  <span className="text-slate-500 block font-semibold">Pendiente (cobro / pago)</span>
                  <span className="font-mono font-bold text-slate-800 text-sm">
                    +{formatoImporteSepa(resumenMovCobrosFiltrados.totalPendiente + resumenMovCobrosFiltrados.totalRetrasado)} € / -{formatoImporteSepa(resumenMovGastosFiltrados.pendiente)} €
                  </span>
                </div>
              </div>

              {/* Filtros: Buscador, Inmueble, Año (actual + 5 previos), Tipo, Categoría */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={gastoSearch}
                    onChange={(e) => setGastoSearch(e.target.value)}
                    placeholder="Buscar concepto, mes, proveedor…"
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
                <select
                  aria-label="Filtrar por inmueble"
                  value={gastoFiltroInmueble}
                  onChange={(e) => setGastoFiltroInmueble(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODOS">Todos los inmuebles</option>
                  {misViviendas.map((v) => (
                    <option key={v.id} value={v.id}>{v.alias || v.direccion}</option>
                  ))}
                </select>
                <select
                  aria-label="Filtrar por año"
                  value={movFiltroAnio}
                  onChange={(e) => setMovFiltroAnio(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODOS">Todos los años</option>
                  {aniosDisponiblesMov.map((a) => (
                    <option key={a} value={String(a)}>{a}</option>
                  ))}
                </select>
                <select
                  aria-label="Filtrar por tipo de movimiento"
                  value={movFiltroTipo}
                  onChange={(e) => setMovFiltroTipo(e.target.value as 'TODOS' | 'GASTO' | 'INGRESO')}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODOS">Ingresos y gastos</option>
                  <option value="INGRESO">Solo ingresos</option>
                  <option value="GASTO">Solo gastos</option>
                </select>
                <select
                  aria-label="Filtrar por categoría de gasto"
                  value={gastoFiltroCategoria}
                  disabled={movFiltroTipo === 'INGRESO'}
                  onChange={(e) => setGastoFiltroCategoria(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium disabled:opacity-50"
                >
                  <option value="TODAS">Todas las categorías</option>
                  {CATEGORIAS_GASTO.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>

              {movimientosUnificados.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                  <TrendingUp className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">Sin movimientos que mostrar</div>
                  <p className="text-xs text-slate-500">
                    No hay ingresos ni gastos registrados con estos filtros.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {movimientosUnificados.map((item) => {
                    if (item.kind === 'GASTO') {
                      const g = item.gasto;
                      return (
                        <div key={item.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                          <div className="flex items-start justify-between flex-wrap gap-2">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-100 text-amber-800">
                                  Gasto · {categoriaDef(g.categoria).label}
                                </span>
                                <span className="font-bold text-sm text-slate-900">{g.concepto}</span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {nombreVivienda(g.inmuebleId)}
                                {g.fechaDevengo ? ` · ${g.fechaDevengo}` : g.periodoMesAnio ? ` · ${etiquetaMesAnio(g.periodoMesAnio)}` : ''}
                                {g.proveedor ? ` · ${g.proveedor}` : ''}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-bold text-rose-700 text-base">
                                -{formatoImporteSepa(g.importe)} €
                              </div>
                              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${badgeGastoClass(g.estado)}`}>
                                {ESTADO_GASTO_LABEL[g.estado] || g.estado}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setGastoDetalleId(gastoDetalleId === g.id ? null : g.id)}
                              className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              {gastoDetalleId === g.id ? 'Ocultar detalle' : 'Ver detalle'}
                            </button>
                            {onSaveGasto && (
                              <button
                                type="button"
                                onClick={() => {
                                  setGastoEditando(g);
                                  setTipoNuevoMovimiento('GASTO');
                                  setShowMovimientoModal(true);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" /> Editar
                              </button>
                            )}
                          </div>
                          {gastoDetalleId === g.id && gastoDetalle && gastoDetalle.id === g.id && (
                            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Proveedor</span>
                                <span className="font-semibold text-slate-800">{gastoDetalle.proveedor || '—'}</span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Tipo</span>
                                <span className="font-semibold text-slate-800">
                                  {gastoDetalle.tipo === 'FINANCIACION' ? 'Financiación' : 'Explotación'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Deducible IRPF</span>
                                <span className="font-semibold text-slate-800">
                                  {gastoDetalle.deducible === true ? 'Sí' : gastoDetalle.deducible === false ? 'No' : '—'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Devengo / Pago</span>
                                <span className="font-semibold text-slate-800">
                                  {gastoDetalle.fechaDevengo || '—'} / {gastoDetalle.fechaPago || '—'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Método de pago</span>
                                <span className="font-semibold text-slate-800 capitalize">{gastoDetalle.metodoPago || '—'}</span>
                              </div>
                              {gastoDetalle.notas ? (
                                <div className="border border-slate-100 rounded-lg px-2.5 py-1.5 col-span-2 md:col-span-3">
                                  <span className="text-slate-500 block">Notas</span>
                                  <span className="text-slate-700">{gastoDetalle.notas}</span>
                                </div>
                              ) : null}
                              {(gastoDetalle.justificanteUrl || gastoDetalle.documento?.url) ? (
                                <div className="col-span-2 md:col-span-3">
                                  <a
                                    href={(gastoDetalle.justificanteUrl || gastoDetalle.documento?.url) as string}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                                  >
                                    Ver justificante / factura
                                  </a>
                                </div>
                              ) : null}
                            </div>
                          )}
                        </div>
                      );
                    }

                    const c = item.cobro;
                    const pendiente = (c.importePrevisto || 0) - (c.importeRecibido || 0);
                    return (
                      <div key={item.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                        <div className="flex items-start justify-between flex-wrap gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-100 text-emerald-800">
                                Ingreso · Alquiler
                              </span>
                              <span className="font-bold text-sm text-slate-900">{c.nombreMes}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {c.inmuebleDireccion || nombreVivienda(c.inmuebleId)}
                              {c.inquilinoNombre ? ` · ${c.inquilinoNombre}` : ''}
                              {c.fechaPago ? ` · Cobrado ${c.fechaPago}` : c.fechaVencimiento ? ` · Vence ${c.fechaVencimiento}` : ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono font-bold text-emerald-700 text-base">
                              +{formatoImporteSepa(c.importeRecibido)} / {formatoImporteSepa(c.importePrevisto)} €
                            </div>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${badgeCobroClass(c.estado)}`}>
                              {etiquetaCobro(c.estado)}
                            </span>
                          </div>
                        </div>
                        <div>
                          <button
                            type="button"
                            onClick={() => setCobroDetalleId(cobroDetalleId === c.id ? null : c.id)}
                            className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            {cobroDetalleId === c.id ? 'Ocultar detalle' : 'Ver detalle'}
                          </button>
                        </div>
                        {cobroDetalleId === c.id && cobroDetalle && cobroDetalle.id === c.id && (
                          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
                            <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <span className="text-slate-500 block">Vencimiento</span>
                              <span className="font-semibold text-slate-800">{cobroDetalle.fechaVencimiento || '—'}</span>
                            </div>
                            <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <span className="text-slate-500 block">Fecha de pago</span>
                              <span className="font-semibold text-slate-800">{cobroDetalle.fechaPago || '—'}</span>
                            </div>
                            <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <span className="text-slate-500 block">Pendiente</span>
                              <span className={`font-mono font-semibold ${pendiente > 0.009 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                {formatoImporteSepa(Math.max(pendiente, 0))} €
                              </span>
                            </div>
                            <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <span className="text-slate-500 block">Método de pago</span>
                              <span className="font-semibold text-slate-800 capitalize">{cobroDetalle.metodoPago || '—'}</span>
                            </div>
                            {cobroDetalle.observaciones ? (
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5 col-span-2 md:col-span-3">
                                <span className="text-slate-500 block">Observaciones</span>
                                <span className="text-slate-700">{cobroDetalle.observaciones}</span>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB: INCIDENCIAS — solo lectura sobre `scopedIncidencias` con la
              puerta `canAccessIncidencia` y el filtro `filtrarIncidencias` del
              motor. No se muestran notas internas ni teléfonos de contacto. */}
          {activeSubTab === 'incidencias' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Incidencias de Tus Viviendas ({incidenciasFiltradas.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Avisos reportados, reparaciones en curso y resoluciones. La gestión (asignación,
                  presupuestos y cierre) la realiza la administración con tus profesionales.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap gap-x-8 gap-y-2 text-xs">
                <div>
                  <span className="text-slate-500 block">Abiertas o en curso</span>
                  <span className="font-bold text-slate-800 text-base">{incAbiertas}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total registradas</span>
                  <span className="font-bold text-slate-800 text-base">{misIncidencias.length}</span>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={incSearch}
                    onChange={(e) => setIncSearch(e.target.value)}
                    placeholder="Buscar por título, descripción..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
                <select
                  value={incFiltroInmueble}
                  onChange={(e) => setIncFiltroInmueble(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODOS">Todas las viviendas</option>
                  {misViviendas.map((v) => (
                    <option key={v.id} value={v.id}>{v.alias || v.direccion}</option>
                  ))}
                </select>
                <select
                  value={incFiltroCategoria}
                  onChange={(e) => setIncFiltroCategoria(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODAS">Todas las categorías</option>
                  {Object.entries(CATEGORIA_INCIDENCIA_LABEL).map(([v, label]) => (
                    <option key={v} value={v}>{label}</option>
                  ))}
                </select>
                <select
                  value={incFiltroPrioridad}
                  onChange={(e) => setIncFiltroPrioridad(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODAS">Todas las prioridades</option>
                  {Object.entries(PRIORIDADES_INCIDENCIA_LABELS).map(([v, meta]) => (
                    <option key={v} value={v}>{meta.label}</option>
                  ))}
                </select>
                <select
                  value={incFiltroEstado}
                  onChange={(e) => setIncFiltroEstado(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-medium"
                >
                  <option value="TODOS">Todos los estados</option>
                  {Object.entries(ESTADOS_INCIDENCIA_LABELS).map(([v, meta]) => (
                    <option key={v} value={v}>{meta.label}</option>
                  ))}
                </select>
              </div>

              {incidenciasFiltradas.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-1">
                  <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">Sin incidencias que mostrar</div>
                  <p className="text-xs text-slate-500">
                    No hay incidencias registradas{incSearch || incFiltroInmueble !== 'TODOS' || incFiltroCategoria !== 'TODAS' || incFiltroPrioridad !== 'TODAS' || incFiltroEstado !== 'TODOS' ? ' con estos filtros' : ' en tus viviendas'}.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {incidenciasFiltradas.map((x) => {
                    const est = ESTADOS_INCIDENCIA_LABELS[x.estado];
                    const pri = PRIORIDADES_INCIDENCIA_LABELS[x.prioridad];
                    return (
                      <div key={x.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                        <div className="flex items-start justify-between flex-wrap gap-2">
                          <div>
                            <div className="font-bold text-sm text-slate-900">
                              {x.numero ? `${x.numero} · ` : ''}{x.titulo}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {CATEGORIA_INCIDENCIA_LABEL[x.categoria] || x.categoria} ·{' '}
                              {x.inmuebleDireccion || nombreVivienda(x.inmuebleId)}
                              {x.fechaCreacion ? ` · ${String(x.fechaCreacion).slice(0, 10)}` : ''}
                            </div>
                          </div>
                          <div className="flex gap-1.5 flex-wrap justify-end">
                            {est ? (
                              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${est.badgeClass}`}>
                                {est.label}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 text-slate-700">
                                {x.estado}
                              </span>
                            )}
                            {pri ? (
                              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${pri.badgeClass}`}>
                                {pri.label}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => setIncDetalleId(incDetalleId === x.id ? null : x.id)}
                            className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold"
                          >
                            {incDetalleId === x.id ? 'Ocultar detalle' : 'Ver detalle'}
                          </button>
                          <button
                            type="button"
                            disabled={incAnalizandoId === x.id}
                            onClick={() => void analizarIncidenciaConIA(x)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-bold disabled:opacity-50"
                          >
                            {incAnalizandoId === x.id ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Analizando con IA...
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                {incAnalisisPorId[x.id] ? 'Actualizar análisis IA' : 'Analizar con IA'}
                              </>
                            )}
                          </button>
                        </div>
                        {incErrorAnalisis[x.id] && (
                          <p role="alert" className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                            {incErrorAnalisis[x.id]}
                          </p>
                        )}
                        {incAnalisisPorId[x.id] && (() => {
                          const ia = incAnalisisPorId[x.id];
                          return (
                            <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2.5 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>Análisis orientativo de la incidencia</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                                    {ia.origenRespuesta === 'PROVEEDOR' ? 'IA real (Gemini)' : 'Análisis asistente'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-indigo-800 font-bold text-[10px]">
                                    Urgencia: {ia.urgenciaEstimada}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-bold text-[10px]">
                                    {ia.especialidadRequerida}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {Array.isArray(ia.posiblesCausas) && ia.posiblesCausas.length > 0 && (
                                  <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                                    <span className="font-bold text-slate-700 block mb-1">Posibles causas</span>
                                    <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                                      {ia.posiblesCausas.map((c: string, i: number) => <li key={i}>{c}</li>)}
                                    </ul>
                                  </div>
                                )}
                                {Array.isArray(ia.posiblesActuaciones) && ia.posiblesActuaciones.length > 0 && (
                                  <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                                    <span className="font-bold text-slate-700 block mb-1">Pasos recomendados</span>
                                    <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                                      {ia.posiblesActuaciones.map((a: string, i: number) => <li key={i}>{a}</li>)}
                                    </ul>
                                  </div>
                                )}
                              </div>

                              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1">
                                <span className="font-bold text-slate-700 block">
                                  Orientación LAU ({String(ia.posibleResponsabilidad || 'PENDIENTE_COMPROBACION').replaceAll('_', ' ')})
                                </span>
                                <p className="text-slate-600">{ia.justificacionResponsabilidad}</p>
                              </div>

                              {ia.relacionSeguros && (
                                <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1">
                                  <span className="font-bold text-slate-700 block">
                                    Seguro ({String(ia.relacionSeguros.posibleCobertura || '').replaceAll('_', ' ')} · {ia.relacionSeguros.ramoRecomendado})
                                  </span>
                                  <p className="text-slate-600">{ia.relacionSeguros.explicacion}</p>
                                </div>
                              )}

                              {Array.isArray(ia.informacionFaltante) && ia.informacionFaltante.length > 0 && (
                                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                                  <span className="font-bold text-amber-900 block mb-0.5">Datos o fotos útiles para confirmar</span>
                                  <p className="text-amber-800">{ia.informacionFaltante.join(' · ')}</p>
                                </div>
                              )}

                              <p className="text-[10px] text-slate-500">{ia.advertenciaLegal}</p>
                            </div>
                          );
                        })()}
                        {incDetalleId === x.id && incDetalle && incDetalle.id === x.id && (
                          <div className="pt-2 border-t border-slate-100 space-y-2 text-[11px]">
                            <p className="text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                              {incDetalle.descripcion}
                            </p>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Origen del aviso</span>
                                <span className="font-semibold text-slate-800">
                                  {ORIGEN_INCIDENCIA_LABEL[incDetalle.origen] || incDetalle.origen || '—'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Profesional asignado</span>
                                <span className="font-semibold text-slate-800">
                                  {incDetalle.profesionalAsignadoNombre ||
                                    incDetalle.trabajoProfesional?.profesionalNombre ||
                                    'Pendiente de asignar'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Inquilino</span>
                                <span className="font-semibold text-slate-800">{incDetalle.inquilinoNombre || '—'}</span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Compromiso / Inicio</span>
                                <span className="font-semibold text-slate-800">
                                  {incDetalle.fechaCompromiso ? String(incDetalle.fechaCompromiso).slice(0, 10) : '—'}
                                  {' / '}
                                  {incDetalle.fechaInicioReparacion ? String(incDetalle.fechaInicioReparacion).slice(0, 10) : '—'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Cierre</span>
                                <span className="font-semibold text-slate-800">
                                  {incDetalle.fechaCierre ? String(incDetalle.fechaCierre).slice(0, 10) : '—'}
                                </span>
                              </div>
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Evidencias</span>
                                <span className="font-semibold text-slate-800">
                                  {(incDetalle.fotografias?.length || 0) + (incDetalle.fotos?.length || 0)} foto(s) ·{' '}
                                  {incDetalle.documentos?.length || 0} doc(s)
                                </span>
                              </div>
                            </div>
                            {typeof incDetalle.resolucion === 'string' && incDetalle.resolucion ? (
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Resolución</span>
                                <span className="text-slate-700">{incDetalle.resolucion}</span>
                              </div>
                            ) : null}
                            {incDetalle.observaciones ? (
                              <div className="border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500 block">Observaciones</span>
                                <span className="text-slate-700">{incDetalle.observaciones}</span>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB: MENSAJES CON INQUILINOS */}
          {activeSubTab === 'mensajes' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Mensajes con Inquilinos
                </h3>
                <p className="text-xs text-slate-500">
                  Habla directamente con tus inquilinos dentro de la app y envía avisos de pago, renovación/revisión de renta o incidencias sin coste.
                </p>
              </div>
              <MensajesInquilinosPanel
                currentUser={currentUser}
                contratos={misContratos}
                incidencias={incidencias}
                onCambioNoLeidos={setMensajesNoLeidos}
              />
            </div>
          )}

          {/* SUBTAB 7: MI PERFIL */}
          {activeSubTab === 'perfil' && (
            <div className="space-y-4 max-w-xl">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Datos de Tu Cuenta</h3>
                <p className="text-xs text-slate-500">
                  Información asociada a tu perfil de acceso y ficha fiscal
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Nombre completo:</span>
                  <span className="font-semibold text-slate-900">
                    {currentUser.nombre} {currentUser.apellidos || ''}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Email:</span>
                  <span className="font-semibold text-slate-900">{currentUser.email}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Teléfono:</span>
                  <span className="font-semibold text-slate-900">{currentUser.telefono || 'No indicado'}</span>
                </div>
                {miFichaPropietario && (
                  <>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">NIF/CIF Fiscal:</span>
                      <span className="font-semibold text-slate-900">{miFichaPropietario.nifCif}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500">Domicilio de Notificaciones:</span>
                      <span className="font-semibold text-slate-900">
                        {miFichaPropietario.direccion}, {miFichaPropietario.ciudad}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Viviendas en propiedad autorizadas:</span>
                  <span className="font-bold text-blue-700">{misViviendas.length} viviendas</span>
                </div>
              </div>

              {puedeEditarFicha && formFicha && (
                <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Mi Ficha Fiscal</h4>
                    <p className="text-xs text-slate-500">
                      Estos datos se guardan en tu ficha de propietario y se conservan al recargar.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-600">Nombre y apellidos / Razón social</span>
                      <input
                        type="text"
                        value={formFicha.nombre}
                        onChange={(e) => setFormFicha({ ...formFicha, nombre: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-slate-600">NIF / CIF / NIE</span>
                      <input
                        type="text"
                        value={formFicha.nifCif}
                        onChange={(e) => setFormFicha({ ...formFicha, nifCif: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-slate-600">Teléfono</span>
                      <input
                        type="tel"
                        value={formFicha.telefono}
                        onChange={(e) => setFormFicha({ ...formFicha, telefono: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-600">Email de contacto</span>
                      <input
                        type="email"
                        value={formFicha.email}
                        onChange={(e) => setFormFicha({ ...formFicha, email: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-600">Domicilio a efectos de notificaciones</span>
                      <input
                        type="text"
                        value={formFicha.direccion}
                        onChange={(e) => setFormFicha({ ...formFicha, direccion: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-slate-600">Ciudad</span>
                      <input
                        type="text"
                        value={formFicha.ciudad}
                        onChange={(e) => setFormFicha({ ...formFicha, ciudad: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-slate-600">Código postal</span>
                      <input
                        type="text"
                        value={formFicha.codigoPostal}
                        onChange={(e) => setFormFicha({ ...formFicha, codigoPostal: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      onClick={handleGuardarFicha}
                      disabled={guardandoFicha}
                      className="inline-flex items-center space-x-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{guardandoFicha ? 'Guardando…' : 'Guardar Mi Ficha'}</span>
                    </button>
                    {mensajeFicha && (
                      <span className="text-xs font-semibold text-slate-600">{mensajeFicha}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal unificado «Añadir gasto o ingreso» */}
      {showMovimientoModal && tipoNuevoMovimiento === 'GASTO' && onSaveGasto && (
        <GastoModal
          gastoParaEditar={gastoEditando}
          inmuebles={misViviendas}
          inmuebleIdInicial={gastoFiltroInmueble !== 'TODOS' ? gastoFiltroInmueble : misViviendas[0]?.id || ''}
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
            !gastoEditando && onSaveContrato ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <label htmlFor="selector-tipo-mov-gasto" className="text-xs font-bold text-slate-700">
                  Tipo de movimiento
                </label>
                <select
                  id="selector-tipo-mov-gasto"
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

      {showMovimientoModal && tipoNuevoMovimiento === 'INGRESO' && onSaveContrato && (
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
                  <h3 className="text-base font-bold text-slate-900">Añadir gasto o ingreso</h3>
                  <p className="text-xs text-slate-500">Registra un gasto o un ingreso de alquiler para cualquiera de tus viviendas</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setShowMovimientoModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {onSaveGasto && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <label htmlFor="selector-tipo-mov-ingreso" className="text-xs font-bold text-slate-700">
                    Tipo de movimiento
                  </label>
                  <select
                    id="selector-tipo-mov-ingreso"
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
                    const cs = misContratos.filter((c) => c.inmuebleId === id);
                    const act = cs.find((c) => c.estado === 'FORMALIZADO_ACTIVO' || c.esVigente) || cs[0];
                    setIngContratoId(act?.id || '');
                    setIngImporte(act ? String(act.rentaMensual || '') : '');
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  {misViviendas.map((v) => (
                    <option key={v.id} value={v.id}>{v.alias || v.direccion}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Contrato *</label>
                <select
                  value={ingContratoId}
                  onChange={(e) => {
                    setIngContratoId(e.target.value);
                    const ct = misContratos.find((c) => c.id === e.target.value);
                    if (ct && !ingImporte) setIngImporte(String(ct.rentaMensual || ''));
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  {misContratos.filter((c) => c.inmuebleId === ingInmuebleId).length === 0 ? (
                    <option value="">Este inmueble no tiene contratos registrados</option>
                  ) : (
                    misContratos
                      .filter((c) => c.inmuebleId === ingInmuebleId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.candidatoNombre || 'Inquilino'} · {c.rentaMensual} €/mes ({c.modalidadAlquiler === 'habitaciones' ? 'Habitación' : 'Completo'})
                        </option>
                      ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Mes</label>
                  <select
                    value={ingMes}
                    onChange={(e) => setIngMes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    {NOMBRES_MESES_ES.map((nm, i) => (
                      <option key={nm} value={i + 1}>{nm}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Año</label>
                  <select
                    value={ingAnio}
                    onChange={(e) => setIngAnio(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    {aniosDisponiblesMov.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Importe (€) *</label>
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
                    onChange={(e) => setIngEstado(e.target.value as 'PAGADO' | 'PENDIENTE')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="PAGADO">Cobrado</option>
                    <option value="PENDIENTE">Pendiente</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha de cobro</label>
                  <input
                    type="date"
                    value={ingFechaPago}
                    disabled={ingEstado !== 'PAGADO'}
                    onChange={(e) => setIngFechaPago(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Método de pago</label>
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">Concepto / observaciones</label>
                <input
                  type="text"
                  value={ingNotas}
                  onChange={(e) => setIngNotas(e.target.value)}
                  placeholder="Ej. Transferencia recibida el día 3"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMovimientoModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={ingGuardando || !ingContratoId}
                onClick={handleGuardarIngresoRapido}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl"
              >
                <Save className="w-4 h-4" />
                <span>{ingGuardando ? 'Guardando…' : 'Guardar ingreso'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {modalGestionContrato && onSaveContrato && (
        <GestionContratoHistoricoModal
          modo={modalGestionContrato.modo}
          abierto={Boolean(modalGestionContrato)}
          onCerrar={() => setModalGestionContrato(null)}
          inmuebles={misViviendas}
          contrato={modalGestionContrato.contrato}
          currentUser={currentUser}
          onGuardarContrato={async (actualizado) => {
            await onSaveContrato(actualizado);
          }}
        />
      )}
    </div>
  );
};
