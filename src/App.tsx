import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { ArrowLeft, UserPlus, X } from 'lucide-react';
import {
  SectionType,
  Candidato,
  Inmueble,
  UserProfile,
  CandidateStatus,
  InformeInteligente,
  RespuestaIncidencia,
  SolicitudAlquiler,
  SolicitudEstado,
  InvitacionVisita,
  VisitSlot,
  SolicitudDocumentacion,
  ItemDocumentoSolicitado,
  SolicitudDocPublicData,
  ContratoFormalizacion,
  HabitacionInmueble,
  Gasto,
  GastoRecurrente,
  Incidencia,
  Prestamo,
  ExpedienteRecomercializacion,
  InmobiliariaDirectorio,
  PropuestaInmobiliaria,
  LeadInmobiliario,
  DocumentoAnalizado,
  SolicitudSeguroImpago,
  ConfiguracionAseguradora,
  GmailIntegracionConfig,
  Propietario,
  UsuarioApp,
  Profesional,
  EnlaceRegistro,
  Especialidad,
  AuditLog,
  ModulosConfig,
  RolDefinicion,
  TrabajoProfesional,
  PolizaSeguro,
} from './types';
import {
  INITIAL_CANDIDATOS,
  INITIAL_INMUEBLES,
  INITIAL_PROPIETARIOS,
  INITIAL_USER_PROFILE,
  INITIAL_SOLICITUDES,
  INITIAL_INVITACIONES,
  INITIAL_VISIT_SLOTS,
  INITIAL_SOLICITUDES_DOC,
  INITIAL_CONTRATOS,
  INITIAL_ASEGURADORAS,
  INITIAL_SOLICITUDES_SEGURO,
  INITIAL_GMAIL_CONFIG,
} from './data/mockData';
import { generarInformeInteligente } from './utils/reportGenerator';
import {
  obtenerTodosCobros,
  generarPeriodosParaContrato,
  actualizarEstadosVencimiento,
} from './utils/cobrosEngine';
import {
  reconciliarCobrosAnualizadosImportados,
  repararContratosRentasyncSinApunteAnual,
} from './lib/importExport/migracionRentasync';
import {
  crearGastoRecurrente,
  generarGastosRecurrentes,
  normalizarRecurrente,
} from './utils/gastosEngine';
import {
  calcularCuotaConstante,
  cuotaDelPeriodo,
  generarTablaAmortizacion,
} from './utils/prestamosEngine';
import {
  seedInitialDataIfEmpty,
  subscribeInmuebles,
  subscribeCandidatos,
  subscribePropietarios,
  subscribeTitularesAmbito,
  subscribeSolicitudes,
  subscribeInvitaciones,
  subscribeVisitSlots,
  subscribeSolicitudesDoc,
  subscribeContratos,
  subscribeGestionesCarteraGestor,
  // BLOQUE B — trabajos para importación de gastos de tesorería
  subscribeTrabajosProfesionales,
  subscribeGastos,
  subscribeGastosRecurrentes,
  subscribePrestamos,
  subscribeExpedientesRecomercializacion,
  subscribeIncidencias,
  subscribeInmobiliarias,
  subscribePropuestasInmobiliaria,
  subscribeLeadsInmobiliarios,
  subscribeAseguradoras,
  subscribeSolicitudesSeguro,
  subscribePolizasSeguras,
  subscribeGmailConfig,
  subscribeUsuarios,
  subscribeProfesionales,
  subscribeEnlacesRegistro,
  subscribeEspecialidades,
  subscribeAuditLogs,
  subscribeModulosConfig,
  saveInmuebleFirestore,
  registrarAuditoriaFirestore,
  saveCandidatoFirestore,
  deleteCandidatoFirestore,
  savePropietarioFirestore,
  saveSolicitudFirestore,
  deleteSolicitudFirestore,
  saveInvitacionFirestore,
  deleteInvitacionFirestore,
  saveVisitSlotFirestore,
  deleteVisitSlotFirestore,
  deleteMultipleSlotsFirestore,
  saveAgendaSlotsFirestore,
  saveSolicitudDocFirestore,
  deleteSolicitudDocFirestore,
  saveContratoFirestore,
  persistirTransicionAlquilerFirestore,
  deleteContratoFirestore,
  saveGastoFirestore,
  deleteGastoFirestore,
  saveGastoRecurrenteFirestore,
  deleteGastoRecurrenteFirestore,
  savePrestamoFirestore,
  deletePrestamoFirestore,
  saveExpedienteRecomercializacionFirestore,
  deleteExpedienteRecomercializacionFirestore,
  saveInmobiliariaFirestore,
  deleteInmobiliariaFirestore,
  savePropuestaInmobiliariaFirestore,
  saveLeadInmobiliarioFirestore,
  deleteFotoInspeccionStorage,
  saveAseguradoraFirestore,
  deleteAseguradoraFirestore,
  saveSolicitudSeguroFirestore,
  deleteSolicitudSeguroFirestore,
  saveGmailConfigFirestore,
  saveUsuarioFirestore,
  saveProfesionalFirestore,
  deleteProfesionalFirestore,
  saveEnlaceRegistroFirestore,
  saveEspecialidadFirestore,
  deleteEspecialidadFirestore,
  saveAuditLogFirestore,
  saveModulosConfigFirestore,
} from './lib/firebase';
import { avisarOperacion } from './feedback/canalFeedback';
import { darDeBajaInmuebleFirestore } from './lib/bajaPatrimonialInmuebleFirestore';
import { puedeDarDeBajaInmueble, puedeLeerTitularidadesInmueble, tieneEscrituraInmueble, type AmbitoEscrituraInmuebles } from './utils/permisosInmueble';
import { aplicarBajaAlEstado, etiquetaMotivoBaja, inmueblesOperativos } from './utils/bajaPatrimonialInmueble';
import type { SolicitudBaja } from './utils/cicloPatrimonialEngine';
import { procesarSnapshotInmuebles } from './lib/snapshotInmueblesCache';
import { esUsuarioMaster } from './lib/adminUsuarios';
import { ambitosInmueblesParcialesActivosDe, inmueblesParcialesActivosDe, inmueblesParcialesEscrituraDe, propietariosGestionadosDe } from './lib/carterasGestion';
import { detectarCambioTitularidad, puedeLeerTitularidadesDe } from './lib/titularidadInmueble';
import { asignarTitularesAlta, type TitularesAltaInmueble } from './lib/altaInmuebleTitulares';
import { guardarTitularidad, subscribeTitularidadesEscopo } from './lib/titularidadesFirestore';
import { clavesTitularidadesIndexadas } from './utils/titularidadesEngine';
import { resolverTokensPublicos } from './lib/tokensPublicos';
import {
  persistirMejorEsfuerzo,
  planificarAltaCandidato,
  planificarGuardadoInvitacion,
} from './lib/invitacionesCandidatos';
import {
  CLAVE_STORAGE_CANDIDATOS,
  CLAVE_STORAGE_INVITACIONES,
  CLAVE_STORAGE_SLOTS,
  reconciliarDesdeStorage,
} from './lib/sincronizacionPestanas';

import { useDialogoAccesible } from './accesibilidad/dialogo';
import { Sidebar } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { Header } from './components/Header';
// INC-06 — pantalla patrimonial de producción (módulo C + persistencia real).
import { PantallaPatrimonial } from './patrimonial/PantallaPatrimonial';
import { CandidateModal } from './components/CandidateModal';
import { SmartReportModal } from './components/SmartReportModal';
import { CrearAgendaVisitasModal } from './components/CrearAgendaVisitasModal';
import {
  adaptarFichaAInmuebleVista,
  cargarFichaPublicaPorToken,
  getFichaPublicaInmueble,
  type FichaPublicaInmueble,
} from './lib/fichaPublicaInmueble';
import { CuestionarioPublicoView } from './components/CuestionarioPublicoView';
import { EnviarCuestionarioModal } from './components/EnviarCuestionarioModal';

import { PortalSolicitudPublicaView } from './components/PortalSolicitudPublicaView';
import { SolicitudDetailModal } from './components/SolicitudDetailModal';
import { CrearEnlaceSolicitudModal } from './components/CrearEnlaceSolicitudModal';
import { PortalVisitaPublicaView } from './components/PortalVisitaPublicaView';
import { CrearSolicitudDocModal } from './components/CrearSolicitudDocModal';
import { DetalleSolicitudDocModal } from './components/DetalleSolicitudDocModal';
import { PortalDocumentacionPublicaView } from './components/PortalDocumentacionPublicaView';
import { FormalizarContratoModal } from './components/FormalizarContratoModal';
import { CrearSolicitudSeguroModal } from './components/CrearSolicitudSeguroModal';
import { DetalleSolicitudSeguroModal } from './components/DetalleSolicitudSeguroModal';
import { ConfiguracionAseguradorasModal } from './components/ConfiguracionAseguradorasModal';

import { DashboardEjecutivoSection } from './components/sections/DashboardEjecutivoSection';
import { InicioSection } from './components/sections/InicioSection';
import { InmueblesSection } from './components/sections/InmueblesSection';
import { CandidatosSection } from './components/sections/CandidatosSection';
import { NuevoCandidatoSection } from './components/sections/NuevoCandidatoSection';
import { AnalisisSection } from './components/sections/AnalisisSection';
import { ConfiguracionSection } from './components/sections/ConfiguracionSection';
import { DatosSection } from './components/sections/DatosSection';
// CAPA TRANSVERSAL §6 (Fase 1): Centro de Ayuda, ayuda contextual y tutoriales
import { CentroAyudaSection } from './components/sections/CentroAyudaSection';
import { TutorialPlayer } from './components/experiencia/TutorialPlayer';
import { servicioProgresoTutoriales } from './lib/progresoTutorialesFirestore';
import { contextoDesdeUsuario, ejecutarConsultaERP, iniciarTutorial, obtenerTutorial, crearProveedorGeminiRemoto, type AccionHost, type ExperienceContext, type ResultadoConsultaERP } from './experiencia';
import type { SesionTutorial } from './experiencia';
import { PreseleccionadosSection } from './components/sections/PreseleccionadosSection';
import { FormalizacionSection } from './components/sections/FormalizacionSection';
import { IngresosYGastosSection } from './components/sections/IngresosYGastosSection';
import { OwnerPortfolioDashboard } from './components/sections/OwnerPortfolioDashboard';
import { HubPropietarioView } from './components/sections/HubPropietarioView';
import { BuscadorAccionesModal } from './components/common/BuscadorAccionesModal';
import { FavoritosPropietarioBar } from './components/common/FavoritosPropietarioBar';
import { GestionContratoHistoricoModal } from './components/modals/GestionContratoHistoricoModal';
import {
  MAX_FAVORITOS_PROPIETARIO,
  cargarFavoritosPropietario,
  cargarRecientesPropietario,
  esHubPropietario,
  guardarFavoritosPropietario,
  hubPadreDeSeccion,
  registrarRecientePropietario,
  type AccionBuscadorDef,
} from './navegacion/hubsPropietario';
import { construirNotificacionesApp } from './components/notifications/NotificacionesBell';
import { VerificarJustificanteModal } from './components/modals/VerificarJustificanteModal';
import type { CobroPeriodo, Titularidad } from './types';
// BLOQUE B — Tesorería (integración canónica 2026-09-20)
import { TesoreriaSection } from './components/sections/TesoreriaSection';
// BLOQUE E (reconciliado): gestión de inquilinos y suministros (gestor)
import { InquilinosSection } from './components/sections/InquilinosSection';
import { SuministrosSection } from './components/sections/SuministrosSection';
import {
  // (saveGastoFirestore/deleteGastoFirestore ya provienen de ./lib/firebase
  // para la colección canónica `gastos`: se renombran las de tesorería)
  deleteGastoFirestore as deleteGastoTesoreriaFirestore,
  saveFicheroSepaFirestore,
  saveGastoFirestore as saveGastoTesoreriaFirestore,
  saveLiquidacionFirestore,
  saveMandatoSepaFirestore,
  saveOrdenPagoFirestore,
  subscribeFicherosSepa,
  subscribeGastos as subscribeGastosTesoreria,
  subscribeLiquidaciones,
  subscribeMandatosSepa,
  subscribeOrdenesPago,
} from './lib/tesoreriaFirestore';
import { configurarAuditWriter } from './tesoreria/notificaciones';
// BLOQUE C — Morosidad avanzada (recobro + expediente): orquestador, repositorio Firestore y GAP 1
import { MorosidadSection } from './components/sections/MorosidadSection';
import {
  cambiarEstado as cambiarEstadoMorosidad,
  detectarYGestionar as detectarMorosidad,
  escalar as escalarMorosidad,
  registrarComunicacion as registrarComunicacionMorosidad,
  registrarCompromiso as registrarCompromisoMorosidad,
  registrarPago as registrarPagoMorosidad,
  recalcularConceptosJuridicos as recalcularJuridicoMorosidad,
  type ContextoCaso,
} from './utils/morosidad/morosidadStore';
import {
  crearRepositorioMorosidadFirestore,
  escritorNotificacionesGAP1,
  savePoliticaMorosidadFirestore,
  subscribeCompromisosMorosidad,
  subscribeExpedientesMorosidad,
  subscribePoliticasMorosidad,
  subscribeResumenMorosidadPropietario,
} from './lib/morosidadFirestore';
import { contextoAutorizacionDesdeUsuario, repositorioNotificacionesFirestore } from './utils/morosidad/puenteGAP1';
import { revisarCompromisosVigentes } from './utils/morosidad/morosidadStore';
import type { CompromisoPago, ExpedienteMorosidad, PoliticaMorosidad, ResumenMorosidadPropietario } from './types/morosidad';
import { suscribirMovimientosSesion } from './lib/conciliacionSession';
import {
  resumenCambiosUsuario,
  validarBajaUsuario,
  aplicarBajaUsuario,
  detalleBajaUsuario,
} from './lib/adminUsuarios';
import type { SesionConciliacion } from './lib/conciliacionSession';
import type {
  FicheroSEPA,
  GastoInmueble,
  LiquidacionPropietario,
  MandatoSEPA,
  OrdenPago,
} from './tesoreria/tipos';
import { FinanciacionSection } from './components/sections/FinanciacionSection';
import { FiscalidadSection } from './components/sections/FiscalidadSection';
import { InformesSection } from './components/sections/InformesSection';
import { ConciliacionBancariaSection } from './components/sections/ConciliacionBancariaSection';
import { FacturacionSection } from './components/sections/FacturacionSection';
import { PolizasSegurosSection } from './components/sections/PolizasSegurosSection';
import { ActasSection } from './components/sections/ActasSection';
import { RecomercializacionSection } from './components/sections/RecomercializacionSection';
import type { ContextoNuevoExpediente } from './components/modals/RecomercializarModal';
import { SeguroImpagoSection } from './components/sections/SeguroImpagoSection';
import { IncidenciasSection } from './components/sections/IncidenciasSection';
import { OperacionesSection } from './components/sections/OperacionesSection';
import { PropietariosSection } from './components/sections/PropietariosSection';
import { PropietarioPortalSection } from './components/sections/PropietarioPortalSection';
import { ProfesionalPortalSection } from './components/sections/ProfesionalPortalSection';
import { InversionSection } from './components/sections/InversionSection';
import { InvitacionCarteraView } from './components/InvitacionCarteraView';
import { CarterasOnboardingPanel } from './components/CarterasOnboardingPanel';
import { PortalRegistroView } from './components/PortalRegistroView';
import { InquilinoPortalShell } from './components/portal-inquilino/InquilinoPortalShell';
import { RegistroInquilinoView } from './components/portal-inquilino/RegistroInquilinoView';
import { LoginView } from './components/LoginView';
import { RegistroAutonomoView } from './components/RegistroAutonomoView';
import { getEnlaceById } from './lib/suministrosFirestore';
import { AdminControlCenter } from './components/admin/AdminControlCenter';
import { esInvitacionNominalPropietario } from './lib/accesoPropietarios';
import { emitirInvitacionNominalFirestore, resolverInvitacionNominalFirestore } from './lib/accesoPropietariosFirebase';
import {
  subscribeAuthState,
  logoutUser,
  isAdmin,
  isPropietario,
  isProfesional,
  canAccessInmueble,
  canAccessContrato,
  canWriteContrato,
  canAccessCandidato,
  syncAuthIndex,
  ADMIN_MASTER_EMAIL,
} from './lib/authService';
import { AuthModal } from './components/modals/AuthModal';
import { CrearUsuarioModal } from './components/modals/CrearUsuarioModal';
import { CrearProfesionalModal } from './components/modals/CrearProfesionalModal';
import { CrearEnlaceRegistroModal } from './components/modals/CrearEnlaceRegistroModal';
import { AvisoIncidenciasDatos } from './components/estado-datos/AvisoIncidenciasDatos';
import { PuertaEstadoDatos } from './components/estado-datos/EstadoDatosPantalla';
import { origenesActivosDePerfil, reportarResultadoGuardado } from './estadoDatos/canalIncidencias';
import type { OrigenDatos } from './estadoDatos/canalIncidencias';
import { useEstadoLecturas } from './estadoDatos/useEstadoLecturas';
import { useGestionesCarteraGestor } from './estadoDatos/useGestionesCarteraGestor';
import { useTitularesAmbito } from './estadoDatos/useTitularesAmbito';
import { ejecutarOperacion } from './feedback/operaciones';
import { incidenciasNoCerradas } from './utils/operacionesEngine';
import { permisosTitulares } from './utils/permisosTitulares';
import { fichasVisiblesDelPropietario } from './lib/titularesModelo';
import { PoliticaPrivacidadModal } from './components/privacidad/PoliticaPrivacidadModal';
import {
  tienePrivacidadAceptada,
  type PerfilPrivacidad,
} from './privacidad/politicaPrivacidad';
import {
  aplicarAceptacionPrivacidadUsuario,
  guardarAceptacionPrivacidadUsuario,
} from './lib/privacidadFirestore';
import type { RelacionesCandidato } from './privacidad/retencionRGPD';
import { cabecerasIA, fetchIA } from './lib/clienteIA';

const CLAVES_LOCALSTORAGE_PERSONALES_LEGACY = [
  'rentselect_propietarios',
  'rentselect_candidatos',
  'rentselect_inmuebles',
  'rentselect_solicitudes',
  'rentselect_invitaciones',
  'rentselect_slots',
  'rentselect_solicitudes_doc',
  'rentselect_contratos',
  'rentselect_solicitudes_seguro',
] as const;

// Route guard por perfil (fuente única; la reutiliza la capa de ayuda/tutoriales §6 sin duplicarla)
const SECCIONES_PROPIETARIO: SectionType[] = [
  'dashboard',
  'hub_viviendas',
  'hub_economico',
  'hub_alquiler',
  'hub_operaciones',
  'propietarios',
  // PROPIETARIOS / TITULARES para el propietario: su ficha de titular (antes no tenía entrada).
  'titulares',
  'inmuebles',
  'inversion',
  // PROPIETARIO gestiona todo el ciclo de vida de sus viviendas: captación, candidatos,
  // visitas, estudio de seguro de impago, análisis, contratos y gestión diaria/fiscal.
  'candidatos',
  'preseleccionados',
  'seguro_impago',
  'analisis',
  'formalizacion',
  'cobros',
  // BLOQUE B — "Mis Liquidaciones" en el portal del propietario
  'tesoreria',
  'gastos',
  'financiacion',
  'conciliacion',
  'facturacion',
  'fiscal',
  'informes',
  'polizas',
  'actas',
  'incidencias',
  'operaciones',
  'recomercializacion',
  // BLOQUE E (reconciliado): el propietario consulta los suministros de sus inmuebles
  'suministros',
  // AUDITORÍA UX PROPIETARIO (2026-09-29): importar/exportar visible de primer nivel
  'datos',
  'configuracion',
  // CAPA TRANSVERSAL §6: Centro de Ayuda (solo lectura)
  'ayuda',
];
const SECCIONES_PROFESIONAL: SectionType[] = ['administracion', 'inmuebles', 'inversion', 'configuracion', 'ayuda'];

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionType>('inicio');
  const [abrirNuevoMovimientoSeq, setAbrirNuevoMovimientoSeq] = useState<number>(0);
  const [inmuebleContextualIA, setInmuebleContextualIA] = useState<string | null>(null);

  const handleIrANuevoIngresoOGasto = () => {
    setActiveSection('cobros');
    setAbrirNuevoMovimientoSeq((prev) => prev + 1);
  };

  const [altaInmuebleDesdePropietarioId, setAltaInmuebleDesdePropietarioId] = useState<string | null>(null);
  // BLOQUE 1 — filtro contextual de pólizas cuando se navega desde el centro
  // operativo de un inmueble (enlace, no duplicación de la sección de seguros).
  const [filtroPolizasInmuebleId, setFiltroPolizasInmuebleId] = useState<string | undefined>(undefined);
  // FASE 3 PRIVACIDAD: no se leen ni se persisten colecciones con datos
  // personales/patrimoniales en localStorage del navegador; viven en memoria
  // durante la sesión autenticada y se obtienen desde Firestore.
  const [propietarios, setPropietarios] = useState<Propietario[]>(INITIAL_PROPIETARIOS);
  const [candidatos, setCandidatos] = useState<Candidato[]>(INITIAL_CANDIDATOS);
  const [inmuebles, setInmuebles] = useState<Inmueble[]>(INITIAL_INMUEBLES);
  const [titularidadesPortfolio, setTitularidadesPortfolio] = useState<Titularidad[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudAlquiler[]>(INITIAL_SOLICITUDES);
  const [invitaciones, setInvitaciones] = useState<InvitacionVisita[]>(INITIAL_INVITACIONES);
  const [slots, setSlots] = useState<VisitSlot[]>(INITIAL_VISIT_SLOTS);
  const [solicitudesDoc, setSolicitudesDoc] = useState<SolicitudDocumentacion[]>(INITIAL_SOLICITUDES_DOC);
  const [contratos, setContratos] = useState<ContratoFormalizacion[]>(INITIAL_CONTRATOS);
  // FASE 2.0: gastos (explotación vs financiación). Colección nueva, sin caché local.
  const [gastos, setGastos] = useState<Gasto[]>([]);
  // FASE 2.2: plantillas de gastos recurrentes.
  const [gastosRecurrentes, setGastosRecurrentes] = useState<GastoRecurrente[]>([]);
  // FASE 2.3: préstamos / hipotecas.
  const [prestamos, setPrestamos] = useState<Prestamo[]>([]);
  // PORTAL PROPIETARIO: incidencias (la suscripción ya viene acotada por propietarioId).
  const [incidencias, setIncidencias] = useState<Incidencia[]>([]);
  // FASE 3.0/3.1: expedientes de recomercialización y contexto de alta.
  const [expedientesRecomerc, setExpedientesRecomerc] = useState<ExpedienteRecomercializacion[]>([]);
  // FASE 3.6: bolsa de inmobiliarias, RFPs (propuestas) y leads.
  const [inmobiliariasDirectorio, setInmobiliariasDirectorio] = useState<InmobiliariaDirectorio[]>([]);
  const [propuestasInmobiliaria, setPropuestasInmobiliaria] = useState<PropuestaInmobiliaria[]>([]);
  const [leadsInmobiliarios, setLeadsInmobiliarios] = useState<LeadInmobiliario[]>([]);
  const [nuevoExpedienteCtx, setNuevoExpedienteCtx] = useState<ContextoNuevoExpediente | null>(null);
  const [aseguradoras, setAseguradoras] = useState<ConfiguracionAseguradora[]>(INITIAL_ASEGURADORAS);
  const [solicitudesSeguro, setSolicitudesSeguro] = useState<SolicitudSeguroImpago[]>(INITIAL_SOLICITUDES_SEGURO);
  const [guardandoPrivacidad, setGuardandoPrivacidad] = useState(false);
  const [errorPrivacidad, setErrorPrivacidad] = useState('');
  const [polizasSeguros, setPolizasSeguros] = useState<PolizaSeguro[]>([]);
  const [gmailConfig, setGmailConfig] = useState<GmailIntegracionConfig>(INITIAL_GMAIL_CONFIG);
  const [userProfile, setUserProfile] = useState<UserProfile>(INITIAL_USER_PROFILE);

  const [selectedCandidateForModal, setSelectedCandidateForModal] = useState<Candidato | null>(null);
  const [selectedCandidateForAnalysis, setSelectedCandidateForAnalysis] = useState<Candidato | null>(null);

  // State for Seguro Impago Modals
  const [showCrearSeguroModal, setShowCrearSeguroModal] = useState<boolean>(false);
  const [candidateForCrearSeguro, setCandidateForCrearSeguro] = useState<Candidato | null>(null);
  const [inmuebleForCrearSeguro, setInmuebleForCrearSeguro] = useState<Inmueble | null>(null);
  const [selectedSolicitudSeguroForDetail, setSelectedSolicitudSeguroForDetail] = useState<SolicitudSeguroImpago | null>(null);
  const [showConfigAseguradorasModal, setShowConfigAseguradorasModal] = useState<boolean>(false);

  // State for Formalizar Contrato Modal (Fase 3)
  const [formalizarModalState, setFormalizarModalState] = useState<{
    isOpen: boolean;
    candidato: Candidato | null;
    inmueble?: Inmueble;
    contrato?: ContratoFormalizacion;
  }>({ isOpen: false, candidato: null });

  // State for Solicitud Alquiler Modal & Public View
  const [selectedSolicitudForModal, setSelectedSolicitudForModal] = useState<SolicitudAlquiler | null>(null);
  const [activePublicSolicitudToken, setActivePublicSolicitudToken] = useState<string | null>(null);
  const [inmuebleForLinkModal, setInmuebleForLinkModal] = useState<Inmueble | null>(null);

  // State for Visita Public Token
  const [activePublicVisitaToken, setActivePublicVisitaToken] = useState<string | null>(null);

  // State for Documentacion Public Token (Fase 2)
  const [activePublicDocToken, setActivePublicDocToken] = useState<string | null>(null);
  const [candidateForCrearDocModal, setCandidateForCrearDocModal] = useState<{
    candidato: Candidato;
    inmueble?: Inmueble;
    invitacion?: InvitacionVisita;
  } | null>(null);
  const [selectedSolicitudDocForDetail, setSelectedSolicitudDocForDetail] = useState<SolicitudDocumentacion | null>(null);

  // State for Crear Agenda Visitas Modal
  const [showCrearAgendaModal, setShowCrearAgendaModal] = useState<boolean>(false);
  const [selectedInmuebleForAgenda, setSelectedInmuebleForAgenda] = useState<string | undefined>(undefined);

  // State for Smart Report modal
  const [selectedCandidateForReport, setSelectedCandidateForReport] = useState<Candidato | null>(null);
  const [activeReport, setActiveReport] = useState<InformeInteligente | null>(null);

  // State for Public/Standalone Questionnaire Token
  const [activePublicQuestionnaireToken, setActivePublicQuestionnaireToken] = useState<string | null>(null);
  // R3: ficha pública mínima para las vistas anónimas (sin documento completo en memoria).
  const [fichaPublicaVista, setFichaPublicaVista] = useState<FichaPublicaInmueble | null>(null);
  const [cargandoFichaPublica, setCargandoFichaPublica] = useState(false);

  // State for Enviar Cuestionario Modal
  const [candidateForEnviarModal, setCandidateForEnviarModal] = useState<Candidato | null>(null);

  // State for Nuevo Candidato Modal
  const [showNuevoCandidatoModal, setShowNuevoCandidatoModal] = useState<boolean>(false);
  // UX-6 §11: el hook del diálogo debe ejecutarse en todos los renders de App,
  // también durante la carga de Auth y en la vista anónima.
  const dialogoNuevoCandidato = useDialogoAccesible(
    { abierto: showNuevoCandidatoModal, onCerrar: () => setShowNuevoCandidatoModal(false) },
    'Registrar nuevo candidato'
  );

  // --- NUEVA CAPA DE USUARIOS, PERFILES, PERMISOS E INVITACIONES ---
  const [usuarios, setUsuarios] = useState<UsuarioApp[]>([]);
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [enlacesRegistro, setEnlacesRegistro] = useState<EnlaceRegistro[]>([]);
  const [especialidades, setEspecialidades] = useState<Especialidad[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [modulosConfig, setModulosConfig] = useState<ModulosConfig | null>(null);
  // BLOQUE B — Tesorería (prefijo tesoreria* para no chocar con los estados canónicos)
  const [tesoreriaLiquidaciones, setTesoreriaLiquidaciones] = useState<LiquidacionPropietario[]>([]);
  const [tesoreriaGastos, setTesoreriaGastos] = useState<GastoInmueble[]>([]);
  const [tesoreriaOrdenesPago, setTesoreriaOrdenesPago] = useState<OrdenPago[]>([]);
  const [tesoreriaFicherosSepa, setTesoreriaFicherosSepa] = useState<FicheroSEPA[]>([]);
  const [tesoreriaMandatosSepa, setTesoreriaMandatosSepa] = useState<MandatoSEPA[]>([]);
  const [tesoreriaTrabajos, setTesoreriaTrabajos] = useState<TrabajoProfesional[]>([]);
  // Espejo de sesión GAP 6 (movimientos + propuestas importados en Conciliación)
  const [tesoreriaSesionConciliacion, setTesoreriaSesionConciliacion] = useState<SesionConciliacion>({ movimientos: [], propuestas: [] });
  // BLOQUE C — Morosidad: expedientes, compromisos, política vigente y espejo del propietario
  const [morosidadExpedientes, setMorosidadExpedientes] = useState<ExpedienteMorosidad[]>([]);
  const [morosidadCompromisos, setMorosidadCompromisos] = useState<CompromisoPago[]>([]);
  const [morosidadPoliticas, setMorosidadPoliticas] = useState<PoliticaMorosidad[]>([]);
  const [morosidadResumenPropietario, setMorosidadResumenPropietario] = useState<ResumenMorosidadPropietario[]>([]);

  // Sesión y autenticación real con Firebase Authentication
  const [currentUser, setCurrentUser] = useState<UsuarioApp | null>(null);
  const [showBuscadorAcciones, setShowBuscadorAcciones] = useState(false);
  const [buscadorModoPersonalizar, setBuscadorModoPersonalizar] = useState(false);
  const [favoritosPropietarioIds, setFavoritosPropietarioIds] = useState<string[]>([]);
  const [recientesPropietarioIds, setRecientesPropietarioIds] = useState<string[]>([]);
  const [showModalContratoAnteriorGlobal, setShowModalContratoAnteriorGlobal] = useState(false);

  useEffect(() => {
    if (!currentUser?.id || currentUser.tipoPerfil !== 'PROPIETARIO') {
      setFavoritosPropietarioIds([]);
      setRecientesPropietarioIds([]);
      return;
    }
    setFavoritosPropietarioIds(cargarFavoritosPropietario(currentUser.id));
    setRecientesPropietarioIds(cargarRecientesPropietario(currentUser.id));
  }, [currentUser?.id, currentUser?.tipoPerfil]);

  useEffect(() => {
    if (!currentUser || currentUser.tipoPerfil !== 'PROPIETARIO') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBuscadorModoPersonalizar(false);
        setShowBuscadorAcciones((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser]);

  const abrirBuscadorAcciones = (modoPersonalizar = false) => {
    setBuscadorModoPersonalizar(modoPersonalizar);
    setShowBuscadorAcciones(true);
  };

  const handleToggleFavoritoPropietario = (accionId: string) => {
    if (!currentUser?.id) return;
    setFavoritosPropietarioIds((prev) => {
      const existe = prev.includes(accionId);
      const next = existe
        ? prev.filter((id) => id !== accionId)
        : prev.length < MAX_FAVORITOS_PROPIETARIO
        ? [...prev, accionId]
        : prev;
      guardarFavoritosPropietario(currentUser.id, next);
      return next;
    });
  };

  const handleEjecutarAccionBuscador = (accion: AccionBuscadorDef) => {
    if (currentUser?.id) {
      setRecientesPropietarioIds(registrarRecientePropietario(currentUser.id, accion.id));
    }
    if (accion.accionDirecta === 'nuevo_gasto_ingreso') {
      handleIrANuevoIngresoOGasto();
      return;
    }
    if (accion.accionDirecta === 'nuevo_contrato_anterior') {
      setShowModalContratoAnteriorGlobal(true);
      return;
    }
    if (accion.accionDirecta === 'nuevo_candidato') {
      setShowNuevoCandidatoModal(true);
      return;
    }
    if (accion.section) {
      setActiveSection(accion.section);
    }
  };

  // BLOQUE 10 · UX-2 — ESTADO DE DATOS: las lecturas del host arrancan en CARGANDO
  // y terminan en LISTO o ERROR; `intento` es el contador de reintento real que
  // vuelve a crear las suscripciones (sin recargar la página). Los datos siguen
  // viviendo en los estados de siempre: aquí sólo se deriva el estado de la LECTURA.
  const {
    intento: intentoLecturas,
    marcarListo,
    iniciarLecturas,
    reintentar: reintentarLecturas,
    reintentarCapacidad,
    intentoDeCapacidad,
    estadoDePantalla,
    incidencias: incidenciasDatos,
    descartarIncidencia,
    descartarIncidencias,
  } = useEstadoLecturas(origenesActivosDePerfil(currentUser?.tipoPerfil, currentUser?.propietarioId));

  // Envuelve el callback de una suscripción: aplica los datos exactamente igual que
  // antes y, además, marca esa lectura como LISTO (UX-2 §5: loading → data/empty).
  const conDatos = useCallback(
    <T,>(origen: OrigenDatos, aplicar: (data: T) => void) =>
      (data: T) => {
        aplicar(data);
        marcarListo(origen);
      },
    [marcarListo]
  );
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  // 1. Suscripción a Firebase Authentication como única fuente de verdad
  useEffect(() => {
    const unsubscribeAuth = subscribeAuthState((fbUser, usuarioApp, loading) => {
      setAuthLoading(loading);
      if (!fbUser) {
        setCurrentUser(null);
        return;
      }

      if (usuarioApp) {
        if (usuarioApp.estado === 'BLOQUEADO' || usuarioApp.estado === 'INACTIVO') {
          logoutUser();
          setCurrentUser(null);
          avisarOperacion({ tipo: 'error', mensaje: 'Tu cuenta se encuentra bloqueada o inactiva. Por favor, contacta con el administrador del sistema.' });
          return;
        }

        setCurrentUser(usuarioApp);
        // Redirigir al panel correspondiente según el perfil
        setActiveSection((prev) => {
          if (usuarioApp.tipoPerfil === 'ADMINISTRADOR') {
            return prev === 'inicio' ? 'administracion' : prev;
          }
          if (usuarioApp.tipoPerfil === 'PROPIETARIO') {
            return 'dashboard';
          }
          if (usuarioApp.tipoPerfil === 'PROFESIONAL') {
            return 'administracion';
          }
          return prev;
        });
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      unsubscribeAuth();
    };
  }, []);

  // ROADMAP-04: cargar solo las relaciones donde esta persona es gestora. La
  // lista resultante acota consultas; las Firestore Rules siguen siendo la
  // autoridad y vuelven a comprobar cada relación y cada inmueble.
  //
  // CAPACIDAD ADICIONAL: Carteras no es una lectura primaria del Portal. Si se
  // deniega, se registra el diagnóstico (`[diag:carteras]`, alcance CAPACIDAD) y
  // la aplicación sigue sin carteras; el resto de datos no se ve afectado. Su
  // reintento es propio (`intentoDeCapacidad`) y lo dispara el botón de su aviso
  // específico vía `reintentarCapacidad('gestiones_cartera')`: no re-suscribe las
  // lecturas primarias ni depende del «Reintentar» global.
  const intentoCarteras = intentoDeCapacidad('gestiones_cartera');
  const gestionesCarteraGestor = useGestionesCarteraGestor(currentUser, intentoCarteras, subscribeGestionesCarteraGestor);

  // FICHAS DE TITULAR DEL ÁMBITO (PR #19). Un PROPIETARIO crea y mantiene TANTAS fichas de titular
  // como necesite; cada una lleva `ambitoPropietarioId == su propietarioId` y esta escucha las lee
  // todas con UNA consulta de igualdad por ese campo (sin tope ni contador). También es CAPACIDAD
  // ADICIONAL con reintento propio (`reintentarCapacidad('titulares_ambito')`): si se deniega, su
  // ficha propia, sus inmuebles y el resto del Portal siguen disponibles y el aviso es específico.
  const intentoTitularesAmbito = intentoDeCapacidad('titulares_ambito');
  const titularesAmbito = useTitularesAmbito(currentUser, intentoTitularesAmbito, subscribeTitularesAmbito);

  const inmuebleIdsParcialesGestionados = useMemo(
    () => currentUser ? inmueblesParcialesActivosDe(gestionesCarteraGestor, currentUser.id) : [],
    [currentUser?.id, gestionesCarteraGestor]
  );
  const ambitosParcialesGestionados = useMemo(
    () => currentUser ? ambitosInmueblesParcialesActivosDe(gestionesCarteraGestor, currentUser.id) : [],
    [currentUser?.id, gestionesCarteraGestor]
  );
  const claveInmueblesParcialesGestionados = ambitosParcialesGestionados
    .map((par) => `${par.propietarioId}:${par.inmuebleId}`).join('|');
  const inmueblesParcialesConEscritura = useMemo(
    () => currentUser ? inmueblesParcialesEscrituraDe(gestionesCarteraGestor, currentUser.id) : [],
    [currentUser?.id, gestionesCarteraGestor]
  );
  const usuarioConAmbitoAlquiler = useMemo(() => currentUser ? ({
    ...currentUser,
    inmueblesDelegadosParciales: inmuebleIdsParcialesGestionados,
    inmueblesDelegadosParcialesEscritura: inmueblesParcialesConEscritura,
  }) : null, [currentUser, inmuebleIdsParcialesGestionados, inmueblesParcialesConEscritura]);

  /**
   * BAJA PATRIMONIAL — ámbito de ESCRITURA por inmueble (espejo de las Rules).
   * Sólo se ofrece la baja a quien ya puede hacer `update` de ese inmueble:
   * Administrador Principal, titular, autorización explícita (`inmuebleIds`),
   * cartera con escritura o delegación parcial con escritura. Un usuario de
   * SÓLO LECTURA no ve la acción (y las Rules la denegarían igualmente).
   */
  const ambitoEscrituraInmuebles = useMemo<AmbitoEscrituraInmuebles>(() => ({
    tipoPerfil: currentUser?.tipoPerfil || null,
    esMaster: (currentUser?.email || '').trim().toLowerCase() === ADMIN_MASTER_EMAIL.trim().toLowerCase(),
    propietarioId: currentUser?.propietarioId || null,
    inmuebleIdsAutorizados: currentUser?.inmuebleIds || [],
    propietariosGestionadosEscritura: propietariosGestionadosDe({
      carterasL: [],
      carterasE: currentUser?.carterasE || [],
    }),
    inmueblesParcialesEscritura: inmueblesParcialesConEscritura,
    // Lectura (carterasL y delegaciones parciales de sólo lectura): sirve para
    // decidir QUÉ titularidades se consultan; no concede escritura.
    propietariosGestionadosLectura: propietariosGestionadosDe({
      carterasL: currentUser?.carterasL || [],
      carterasE: [],
    }),
    inmueblesParcialesLectura: inmuebleIdsParcialesGestionados,
  }), [currentUser, inmueblesParcialesConEscritura, inmuebleIdsParcialesGestionados]);

  // 2. Route Guard Estricto de Navegación por Perfil
  useEffect(() => {
    if (!currentUser) return;
    const perfil = currentUser.tipoPerfil;

    if (perfil === 'PROPIETARIO') {
      const allowedSections = SECCIONES_PROPIETARIO;
      if (!allowedSections.includes(activeSection)) {
        setActiveSection('propietarios');
      }
    } else if (perfil === 'PROFESIONAL') {
      const allowedSections = currentUser.roles?.includes('GESTOR_PATRIMONIAL')
        ? [...SECCIONES_PROFESIONAL, 'formalizacion', 'cobros'] as SectionType[]
        : SECCIONES_PROFESIONAL;
      if (!allowedSections.includes(activeSection)) {
        setActiveSection('administracion');
      }
    }
  }, [currentUser, activeSection]);

  // 3. Aislamiento y Ámbito de Datos (RBAC & Tenant Scoping)
  const scopedInmuebles = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return inmuebles;
    const gestionadosPid = new Set(propietariosGestionadosDe({
      carterasL: currentUser.carterasL || [],
      carterasE: currentUser.carterasE || [],
    }));
    const parciales = new Set(inmuebleIdsParcialesGestionados);
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      return inmuebles.filter((i) =>
        (currentUser.propietarioId && (i.propietarioId === currentUser.propietarioId || i.propietarioPrincipalId === currentUser.propietarioId || i.titularesIds?.includes(currentUser.propietarioId))) ||
        (currentUser.inmuebleIds && currentUser.inmuebleIds.includes(i.id)) ||
        gestionadosPid.has(i.propietarioId || i.propietarioPrincipalId || '') || parciales.has(i.id)
      );
    }
    if (currentUser.tipoPerfil === 'PROFESIONAL') {
      const prof = profesionales.find((p) => p.id === currentUser.profesionalId || p.usuarioId === currentUser.id);
      return inmuebles.filter((i) =>
        (prof?.inmuebleIdsAsignados && prof.inmuebleIdsAsignados.includes(i.id)) ||
        (currentUser.inmuebleIds && currentUser.inmuebleIds.includes(i.id)) ||
        gestionadosPid.has(i.propietarioId || i.propietarioPrincipalId || '') || parciales.has(i.id)
      );
    }
    return [];
  }, [currentUser, inmuebles, profesionales, inmuebleIdsParcialesGestionados]);

  // Proyección, nunca otro estado: la baja y cada snapshot actualizan todas las
  // vistas operativas a la vez. El ámbito completo conserva las referencias históricas.
  const inmueblesCarteraOperativa = useMemo(() => inmueblesOperativos(scopedInmuebles), [scopedInmuebles]);

  const scopedPropietarios = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return propietarios;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      return propietarios.filter((p) =>
        p.id === currentUser.propietarioId ||
        p.email.toLowerCase() === currentUser.email.toLowerCase()
      );
    }
    return [];
  }, [currentUser, propietarios]);

  // «Propietarios / Titulares»: SOLO esta lista (más el alta de inmuebles y el Portal para elegir
  // titulares) incorpora las fichas de titular del ámbito. `scopedPropietarios` no se toca: Tesorería,
  // Facturación y el resto siguen leyendo `propietarios[0]` como ficha propia.
  //  · PROPIETARIO: su ficha (primera) + TODAS las fichas de su ámbito, sin tope. La unión de la
  //    lista local (altas de esta sesión) y de la escucha por ámbito se deduplica por id; nunca
  //    entra una ficha que no sea suya ni esté en su ámbito.
  //  · ADMINISTRADOR: todas las fichas, como siempre.
  const titularesVisibles = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return propietarios;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const porId = new Map<string, Propietario>();
      for (const ficha of propietarios) porId.set(ficha.id, ficha);
      for (const ficha of titularesAmbito) porId.set(ficha.id, ficha);
      return fichasVisiblesDelPropietario([...porId.values()], currentUser);
    }
    return [];
  }, [currentUser, propietarios, titularesAmbito]);

  // Suscripción acotada a titularidades reales del ámbito para que el Panel Principal
  // reparta los ingresos/gastos con los porcentajes vigentes exactos (N-TITULARES).
  const viviendasConTitularidadesApp = useMemo(() => {
    if (!currentUser || currentUser.tipoPerfil !== 'PROPIETARIO') return [];
    const pid = currentUser.propietarioId;
    return scopedInmuebles.filter((inm) => puedeLeerTitularidadesDe(inm, pid));
  }, [currentUser, scopedInmuebles]);
  const viviendasConTitularidadesAppRef = React.useRef(viviendasConTitularidadesApp);
  viviendasConTitularidadesAppRef.current = viviendasConTitularidadesApp;
  const clavesTitularidadesPortfolio = useMemo(
    () =>
      clavesTitularidadesIndexadas(viviendasConTitularidadesApp)
        .map((c) => c.clave)
        .join('|'),
    [viviendasConTitularidadesApp]
  );
  useEffect(() => {
    if (!clavesTitularidadesPortfolio) {
      setTitularidadesPortfolio([]);
      return;
    }
    return subscribeTitularidadesEscopo(
      { inmuebles: viviendasConTitularidadesAppRef.current },
      setTitularidadesPortfolio
    );
  }, [clavesTitularidadesPortfolio]);

  const scopedContratos = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return contratos;
    if (currentUser.tipoPerfil === 'PROPIETARIO' || currentUser.tipoPerfil === 'PROFESIONAL') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      const allowedPids = new Set([
        ...(currentUser.propietarioId ? [currentUser.propietarioId] : []),
        ...propietariosGestionadosDe({
          carterasL: currentUser.carterasL || [],
          carterasE: currentUser.carterasE || [],
        }),
      ]);
      return contratos.filter((c) => allowedPids.has(c.propietarioId || '') || allowedInmIds.has(c.inmuebleId));
    }
    return [];
  }, [currentUser, contratos, scopedInmuebles]);

  // BLOQUE B — Liquidaciones con aislamiento por propietario (admin: todas)
  // BLOQUE C — Contexto de caso del orquestador de morosidad (repositorio Firestore
  // + dispatcher GAP 1). La UI nunca escribe colecciones directamente ni calcula importes.
  const morosidadContexto = useMemo<ContextoCaso>(() => {
    const repositorio = crearRepositorioMorosidadFirestore({
      leerContratos: () => contratos,
      guardarContrato: async (c) => {
        await saveContratoFirestore(c);
      },
      audit: async (accion, descripcion, detalles) => {
        if (!currentUser) return;
        await saveAuditLogFirestore({
          usuarioId: currentUser.id,
          usuarioEmail: currentUser.email,
          usuarioNombre: currentUser.nombre,
          accion,
          descripcion,
          entidadAfectada: 'modulo',
          idAfectado: String(detalles.expedienteId || detalles.contratoId || 'morosidad'),
          resultado: 'EXITO',
          detalles,
        });
      },
      actor: currentUser ? { id: currentUser.id, nombre: currentUser.nombre, email: currentUser.email } : null,
    });
    return {
      repositorio,
      actor: currentUser ? { id: currentUser.id, nombre: currentUser.nombre, email: currentUser.email } : null,
      dispatcher: {
        autorizacion: contextoAutorizacionDesdeUsuario(currentUser),
        repositorio: repositorioNotificacionesFirestore(escritorNotificacionesGAP1),
        // Sin proveedor de email declarado ⇒ GAP 1 registra la comunicación pero
        // NUNCA afirma entrega real (safe-mode). Lo mismo aplica a burofax/WhatsApp.
        emailProvider: null,
      },
      destinatarios: {
        propietario: null,
        usuarioIdPropietario: currentUser?.id,
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, contratos]);

  const scopedMorosidad = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return morosidadExpedientes;
    return []; // el propietario no lee `expedientes_morosidad`: usa el espejo recortado
  }, [currentUser, morosidadExpedientes]);

  const scopedMorosidadCompromisos = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return morosidadCompromisos;
    return [];
  }, [currentUser, morosidadCompromisos]);

  const morosidadAbiertaCount = useMemo(
    () => scopedMorosidad.filter((e) => e.saldoPendiente > 0.009 && e.estado !== 'CERRADA').length,
    [scopedMorosidad],
  );

  const handleSaveMorosidadPolitica = async (pol: PoliticaMorosidad) => {
    setMorosidadPoliticas((prev) => {
      const exists = prev.some((p) => p.id === pol.id);
      return exists ? prev.map((p) => (p.id === pol.id ? pol : p)) : [pol, ...prev];
    });
    await savePoliticaMorosidadFirestore(pol);
  };

  const scopedLiquidaciones = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return tesoreriaLiquidaciones;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      return tesoreriaLiquidaciones.filter(
        (l) => l.propietarioId && l.propietarioId === currentUser.propietarioId
      );
    }
    return [];
  }, [currentUser, tesoreriaLiquidaciones]);

  // FASE 2.0: gastos visibles. La suscripción ya viene acotada para el propietario;
  // aquí se refuerza el filtro (defensa en profundidad) y se entrega todo al admin.
  const scopedGastos = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return gastos;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      return gastos.filter(
        (g) =>
          (currentUser.propietarioId && g.propietarioId === currentUser.propietarioId) ||
          allowedInmIds.has(g.inmuebleId)
      );
    }
    return []; // Los profesionales no acceden a datos económicos.
  }, [currentUser, gastos, scopedInmuebles]);

  // FASE 2.2: plantillas recurrentes visibles (la suscripción ya viene acotada).
  const scopedRecurrentes = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return gastosRecurrentes;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      return gastosRecurrentes.filter(
        (r) =>
          (currentUser.propietarioId && r.propietarioId === currentUser.propietarioId) ||
          allowedInmIds.has(r.inmuebleId)
      );
    }
    return [];
  }, [currentUser, gastosRecurrentes, scopedInmuebles]);

  // FASE 2.3: préstamos visibles (la suscripción ya viene acotada por propietario).
  const scopedPrestamos = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return prestamos;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      return prestamos.filter(
        (p) =>
          (currentUser.propietarioId && p.propietarioId === currentUser.propietarioId) ||
          allowedInmIds.has(p.inmuebleId)
      );
    }
    return [];
  }, [currentUser, prestamos, scopedInmuebles]);

  // PORTAL PROPIETARIO: incidencias visibles (la suscripción ya viene acotada;
  // aquí se refuerza el filtro igual que en gastos — defensa en profundidad).
  const scopedIncidencias = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return incidencias;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      return incidencias.filter(
        (x) =>
          (currentUser.propietarioId && x.propietarioId === currentUser.propietarioId) ||
          allowedInmIds.has(x.inmuebleId)
      );
    }
    return [];
  }, [currentUser, incidencias, scopedInmuebles]);

  // UX-7 §4: contador real del menú (antes el badge de incidencias no se alimentaba
  // nunca). Se apoya en el helper canónico del motor de operaciones sobre la misma
  // lista acotada por perfil que ve la sección; no cambia ninguna regla de negocio.
  const incidenciasAbiertasCount = useMemo(
    () => incidenciasNoCerradas(scopedIncidencias).length,
    [scopedIncidencias]
  );

  // FASE 3.0: expedientes de recomercialización visibles (la suscripción ya
  // viene acotada por propietarioId; aquí se refuerza por inmueble asignado).
  const scopedExpedientesRecomerc = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return expedientesRecomerc;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      return expedientesRecomerc.filter(
        (e) =>
          (currentUser.propietarioId && e.propietarioId === currentUser.propietarioId) ||
          allowedInmIds.has(e.inmuebleId)
      );
    }
    return [];
  }, [currentUser, expedientesRecomerc, scopedInmuebles]);

  // Cobros derivados de los contratos visibles para el usuario (con su histórico por inmuebleId).
  // El motor genera los periodos al vuelo cuando un contrato aún no los tiene persistidos.
  const scopedCobros = useMemo(() => obtenerTodosCobros(scopedContratos), [scopedContratos]);

  // Número de mensualidades que requieren atención: ya vencidas y no cobradas o en incidencia.
  const cobrosPendientesCount = useMemo(() => {
    const hoy = new Date();
    hoy.setHours(23, 59, 59, 999);
    return scopedCobros.filter((c) => {
      if (c.estado === 'RETRASADO' || c.estado === 'INCIDENCIA') return true;
      if (c.estado === 'PENDIENTE' && c.fechaVencimiento) {
        return new Date(`${c.fechaVencimiento}T23:59:59`) <= hoy;
      }
      return false;
    }).length;
  }, [scopedCobros]);

  const [showVerificarJustificanteModal, setShowVerificarJustificanteModal] = useState(false);

  const handleConfirmarCobroBanco = React.useCallback(async (cobro: CobroPeriodo) => {
    const ctr = scopedContratos.find((c) => c.id === cobro.contratoId);
    if (!ctr) return;
    const ahora = new Date().toISOString();
    const registroCobros = (ctr.registroCobros || []).map((c) => {
      if (c.id !== cobro.id) return c;
      return {
        ...c,
        pendienteCorroborarBanco: false,
        estado: 'VERIFICADO' as const,
        ultimaModificacion: ahora,
        observaciones: 'Corroborado con el banco.',
        historialCambios: [
          ...(c.historialCambios || []),
          {
            id: `hist_conf_${Date.now()}`,
            fecha: ahora,
            usuarioId: currentUser?.id,
            usuarioNombre: currentUser?.nombre || 'Propietario',
            accion: 'Pago corroborado en banco',
            estadoAnterior: c.estado,
            estadoNuevo: 'VERIFICADO' as const,
          },
        ],
      };
    });
    const contratoActualizado: ContratoFormalizacion = {
      ...ctr,
      registroCobros,
      fechaActualizacion: ahora,
    };
    try {
      await saveContratoFirestore(contratoActualizado);
      setContratos((prev) =>
        prev.map((c) => (c.id === contratoActualizado.id ? contratoActualizado : c))
      );
      avisarOperacion({
        tipo: 'exito',
        mensaje: `Ingreso de ${cobro.nombreMes} corroborado en el banco.`,
      });
    } catch (err) {
      avisarOperacion({
        tipo: 'error',
        mensaje: err instanceof Error ? err.message : 'No se pudo corroborar el ingreso en el banco.',
      });
    }
  }, [scopedContratos, currentUser]);

  const notificacionesApp = useMemo(
    () =>
      construirNotificacionesApp({
        cobros: scopedCobros,
        incidencias: scopedIncidencias,
        contratos: scopedContratos,
      }),
    [scopedCobros, scopedIncidencias, scopedContratos]
  );

  const scopedCandidatos = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return candidatos;
    if (currentUser.tipoPerfil === 'PROPIETARIO') {
      const allowedInmIds = new Set(scopedInmuebles.map((i) => i.id));
      return candidatos.filter((c) => c.inmuebleId && allowedInmIds.has(c.inmuebleId));
    }
    return []; // Los profesionales tienen acceso CERO a candidatos
  }, [currentUser, candidatos, scopedInmuebles]);

  const scopedProfesionales = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.tipoPerfil === 'ADMINISTRADOR') return profesionales;
    if (currentUser.tipoPerfil === 'PROFESIONAL') {
      return profesionales.filter((p) => p.id === currentUser.profesionalId || p.usuarioId === currentUser.id);
    }
    return profesionales;
  }, [currentUser, profesionales]);

  // Modales de administración
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  // CAPA TRANSVERSAL §6: sesión de tutorial en memoria (estado UI); el progreso persiste vía servicioProgresoTutoriales (F3)
  const [sesionTutorial, setSesionTutorial] = useState<SesionTutorial | null>(null);
  const seccionesAccesibles = useMemo<SectionType[] | undefined>(() => {
    if (currentUser?.tipoPerfil === 'PROPIETARIO') return SECCIONES_PROPIETARIO;
    if (currentUser?.tipoPerfil === 'PROFESIONAL') return currentUser.roles?.includes('GESTOR_PATRIMONIAL')
      ? [...SECCIONES_PROFESIONAL, 'formalizacion', 'cobros'] as SectionType[]
      : SECCIONES_PROFESIONAL;
    return undefined; // ADMINISTRADOR: sin restricción de secciones
  }, [currentUser]);
  const tutorialActivo = sesionTutorial ? obtenerTutorial(sesionTutorial.tutorialId) : undefined;
  // §6 F4: proveedor IA (Gemini vía servidor; sin clave → el motor cae al resolutor local) y
  // ejecución de acciones validadas del asistente con los medios del host (route guard intacto).
  const proveedorIA = useMemo(() => crearProveedorGeminiRemoto(fetchIA), []);
  const mainRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (activeSection !== 'inmuebles') setInmuebleContextualIA(null);
  }, [activeSection]);

  // BLOQUE 10 · UX-5 §7: al cambiar de sección la vista vuelve arriba y el foco pasa al
  // contenido, para que la nueva pantalla no aparezca «abierta por la mitad» (sobre todo
  // al navegar desde el menú móvil). No se ejecuta en la primera carga: mover el foco
  // durante el arranque desorienta a lectores de pantalla.
  const primerRenderSeccion = useRef(true);
  useEffect(() => {
    if (primerRenderSeccion.current) {
      primerRenderSeccion.current = false;
      return;
    }
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    mainRef.current?.focus();
  }, [activeSection]);
  useEffect(() => setInmuebleContextualIA(null), [currentUser?.id]);
  const inmuebleVisibleContextual = activeSection === 'inmuebles'
    ? scopedInmuebles.find((inmueble) => inmueble.id === inmuebleContextualIA)
    : undefined;
  const contextoAsistente: ExperienceContext = useMemo(() => contextoDesdeUsuario(currentUser, activeSection, {
    accessibleSections: seccionesAccesibles,
    userId: currentUser?.id,
    holderId: currentUser?.propietarioId,
    portfolioIds: currentUser?.carterasL ?? [],
    ...(inmuebleVisibleContextual ? { entityType: 'inmueble', entityId: inmuebleVisibleContextual.id, state: inmuebleVisibleContextual.estado } : {}),
  }), [currentUser, activeSection, seccionesAccesibles, inmuebleVisibleContextual]);
  const consultarAsistente = useCallback(async (accion: Extract<AccionHost, { tipo: 'CONSULTAR' }>): Promise<ResultadoConsultaERP> => {
    if (!currentUser || contextoAsistente.userId !== currentUser.id) {
      return { estado: 'NO_DISPONIBLE', capabilityId: accion.capabilityId, titulo: 'Sesión no disponible', resumen: 'No se pudo verificar la sesión actual.', motorOficial: 'RBAC', hechos: [], ambito: 'AMBITO_AUTORIZADO' };
    }
    const resultado = ejecutarConsultaERP(accion.capabilityId, accion.parametros, contextoAsistente, {
      gastos: scopedGastos,
      cobros: scopedCobros,
      incidencias: scopedIncidencias,
      inmuebleIdsAutorizados: scopedInmuebles.map((i) => i.id),
    });
    if (resultado.estado !== 'NO_DISPONIBLE') {
      await saveAuditLogFirestore({
        usuarioId: currentUser.id,
        usuarioEmail: currentUser.email,
        usuarioNombre: currentUser.nombre,
        accion: 'CONSULTA_IA_DATOS',
        descripcion: 'Consulta asistida ejecutada sobre datos accesibles; no se conserva el texto de la pregunta.',
        entidadAfectada: 'modulo',
        idAfectado: accion.capabilityId,
        resultado: 'EXITO',
        detalles: {
          capabilityId: accion.capabilityId,
          motorOficial: resultado.motorOficial,
          estadoResultado: resultado.estado,
          cantidadHechos: resultado.hechos.length,
          ambito: resultado.ambito,
        },
      });
    }
    return resultado;
  }, [currentUser, contextoAsistente, scopedGastos, scopedCobros, scopedIncidencias, scopedInmuebles]);
  const ejecutarAccionAsistente = useCallback((accion: Exclude<AccionHost, { tipo: 'NINGUNA' }>) => {
    if (accion.tipo === 'NAVEGAR' || (accion.tipo === 'EXPLICAR' && accion.route)) {
      setActiveSection(accion.route as SectionType);
    } else if (accion.tipo === 'TUTORIAL') {
      const t = obtenerTutorial(accion.tutorialId);
      if (t) setSesionTutorial(iniciarTutorial(t));
    }
  }, []);
  const [showCrearUsuarioModal, setShowCrearUsuarioModal] = useState<boolean>(false);
  const [selectedUserForEdit, setSelectedUserForEdit] = useState<UsuarioApp | undefined>(undefined);
  const [showCrearProfesionalModal, setShowCrearProfesionalModal] = useState<boolean>(false);
  const [selectedProfForEdit, setSelectedProfForEdit] = useState<Profesional | undefined>(undefined);
  const [showCrearEnlaceModal, setShowCrearEnlaceModal] = useState<boolean>(false);
  const [selectedEnlaceForEdit, setSelectedEnlaceForEdit] = useState<EnlaceRegistro | undefined>(undefined);

  // Token de registro público (por enlace o invitación)
  const [activePublicRegistroToken, setActivePublicRegistroToken] = useState<string | null>(null);
  const [activePublicRegistroInqId, setActivePublicRegistroInqId] = useState<string | null>(null); // BLOQUE E
  const [activePublicRegistroPropId, setActivePublicRegistroPropId] = useState<string | null>(null); // ACCESO-PROPIETARIOS: nominal (?registroProp={enlaceId})
  // REGISTRO AUTÓNOMO: alta sin invitación (propietario/profesional).
  const [carteraInvitada, setCarteraInvitada] = useState(() => new URLSearchParams(window.location.search).get('cartera'));
  const [showRegistroAutonomo, setShowRegistroAutonomo] = useState(false);
  // ?registro= con ID directo: lectura puntual (get anónimo si el enlace está
  // activo; sin listar la colección). Los tokens usan las listas cargadas.
  const [enlaceDirectoRegistro, setEnlaceDirectoRegistro] = useState<EnlaceRegistro | null>(null);

  useEffect(() => {
    if (!activePublicRegistroToken || !activePublicRegistroToken.startsWith('enlace_')) {
      setEnlaceDirectoRegistro(null);
      return;
    }
    let vivo = true;
    (async () => {
      const enl = await getEnlaceById(activePublicRegistroToken);
      if (vivo) setEnlaceDirectoRegistro(enl);
    })();
    return () => {
      vivo = false;
    };
  }, [activePublicRegistroToken]);

  // Public subscriptions and URL token checking
  useEffect(() => {
    const checkUrlForTokens = () => {
      const pathname = window.location.pathname;
      const hash = window.location.hash;
      const params = new URLSearchParams(window.location.search);

      // Check Registro / Invitación Token
      let regToken = params.get('registro') || params.get('invitacion') || params.get('tokenRegistro');
      if (pathname.includes('/registro/')) {
        regToken = pathname.split('/registro/')[1];
      } else if (hash.includes('registro/')) {
        regToken = hash.split('registro/')[1];
      }
      if (regToken) {
        setActivePublicRegistroToken(regToken);
      }

      // BLOQUE E: invitación de inquilino (?registroInq={enlaceId})
      const regInq = params.get('registroInq');
      if (regInq) {
        setActivePublicRegistroInqId(regInq);
      }

      // ACCESO-PROPIETARIOS: invitación nominal de propietario (?registroProp={enlaceId})
      const regProp = params.get('registroProp');
      if (regProp) {
        setActivePublicRegistroPropId(regProp);
      }

      // Check Visita Public Token
      // DELTA-C (tokens): los 4 tokens heredados se resuelven con el helper
      // puro (montaje + hashchange, sistema de navegación de main intacto).
      // Token presente → se conserva; ausente → se limpia (null), de modo que
      // cambiar de superficie pública no conserva un token incompatible.
      // Las rutas nuevas de main (?registro/?registroInq/?registroProp) siguen
      // set-only más arriba y no se tocan.
      const tokensPublicos = resolverTokensPublicos(window.location);
      setActivePublicVisitaToken(tokensPublicos.visita);
      setActivePublicSolicitudToken(tokensPublicos.solicitud);
      setActivePublicDocToken(tokensPublicos.documentacion);
      setActivePublicQuestionnaireToken(tokensPublicos.cuestionario);
    };

    checkUrlForTokens();
    window.addEventListener('hashchange', checkUrlForTokens);

    // R3: `inmuebles` (documentos completos con datos privados) YA NO se
    // suscribe aquí: vive en el efecto autenticado. Las vistas anónimas
    // resuelven la ficha pública mínima por id (efecto R3 posterior).

    const unsubscribeEspecialidadesHook = subscribeEspecialidades(conDatos<Especialidad[]>('especialidades', (data) => {
      setEspecialidades(data);
    }));

    const unsubscribeModulosHook = subscribeModulosConfig((data) => {
      if (data) setModulosConfig(data);
    });

    return () => {
      window.removeEventListener('hashchange', checkUrlForTokens);
      unsubscribeEspecialidadesHook();
      unsubscribeModulosHook();
    };
  }, [currentUser]);

  // DELTA-C (pestañas): coherencia local entre pestañas para candidatos,
  // invitaciones y slots (merge por id ante eventos `storage`). NUNCA toca
  // inmuebles (clave ignorada), no escribe en Firestore y no usa la caché
  // antigua de C: respeta `snapshotInmueblesCache.ts` como única vía
  // Firestore → estado/caché de lectura para inmuebles.
  useEffect(() => {
    const sincronizarDesdeOtraPestana = (e: StorageEvent) => {
      if (e.key === CLAVE_STORAGE_CANDIDATOS) {
        setCandidatos((prev) => reconciliarDesdeStorage(e.key, e.newValue, prev) ?? prev);
      } else if (e.key === CLAVE_STORAGE_INVITACIONES) {
        setInvitaciones((prev) => reconciliarDesdeStorage(e.key, e.newValue, prev) ?? prev);
      } else if (e.key === CLAVE_STORAGE_SLOTS) {
        setSlots((prev) => reconciliarDesdeStorage(e.key, e.newValue, prev) ?? prev);
      }
      // Cualquier otra clave (incluida `rentselect_inmuebles`) se ignora.
    };
    window.addEventListener('storage', sincronizarDesdeOtraPestana);
    return () => window.removeEventListener('storage', sincronizarDesdeOtraPestana);
  }, []);

  // Authenticated subscriptions (attached strictly when a user is authenticated)
  // Limpieza única de claves heredadas con datos personales en navegadores antiguos.
  useEffect(() => {
    try {
      CLAVES_LOCALSTORAGE_PERSONALES_LEGACY.forEach((clave) => localStorage.removeItem(clave));
    } catch {
      // Navegador con almacenamiento bloqueado: nada que limpiar.
    }
  }, []);

  // UX-2: `intentoLecturas` vuelve a ejecutar este efecto al pulsar «Reintentar»,
  // de modo que la lectura se rehace de verdad (nuevas suscripciones, sin recargar).
  useEffect(() => {
    if (!currentUser) return;

    iniciarLecturas();

    if (currentUser.tipoPerfil === 'ADMINISTRADOR') {
      seedInitialDataIfEmpty();
    }

    // FASE 1.4: ámbito de datos para que las escuchas nunca soliciten la
    // colección completa a un propietario (defensa en profundidad; la UI ya
    // filtraba, pero ahora la propia consulta queda acotada en origen).
    const dataScope = {
      id: currentUser.id,
      email: currentUser.email,
      tipoPerfil: currentUser.tipoPerfil,
      propietarioId: currentUser.propietarioId,
      inmuebleIds: currentUser.inmuebleIds || [],
      // D2b: carteras gestionadas (proyección D1R leída del espejo por
      // authService). Sólo acota las CONSULTAS: la autorización efectiva
      // está en las reglas (carterasL/carterasE sólo las escribe el master).
      // ORDEN 2: unión canónica (única derivación autorizada L ∪ E).
      propietariosGestionados: propietariosGestionadosDe({
        carterasL: currentUser.carterasL || [],
        carterasE: currentUser.carterasE || [],
      }),
      inmueblesGestionadosParciales: inmuebleIdsParcialesGestionados,
      ambitosParcialesGestionados,
    };

    // D2a: suscripción de inmuebles CON ÁMBITO (propios ∪ autorizados
    // explícitos; colección completa sólo para el ámbito administrativo
    // legítimo). Las reglas ya no permiten a un usuario ordinario listar o
    // leer la colección completa (cierre de F5-1).
    //
    // FASE 4 D2a: un snapshot vacío (consulta legítimamente acotada a cero
    // resultados) NUNCA dispara restauración caché -> Firestore; la única
    // dirección automática es Firestore -> caché de lectura.
    const unsubscribeInm = subscribeInmuebles(conDatos<Inmueble[]>('inmuebles', (data) => {
      procesarSnapshotInmuebles(data, {
        setInmuebles,
        escribirCacheLectura: () => {
          // Sin caché persistente de inmuebles en localStorage (Fase 3 privacidad).
        },
      });
    }), dataScope);

    const unsubscribeCand = subscribeCandidatos(conDatos<Candidato[]>('candidatos', (data) => {
      if (data && data.length > 0) {
        setCandidatos(data);
      } else if (currentUser.tipoPerfil === 'ADMINISTRADOR') {
        setCandidatos((current) => {
          if (current.length > 0) {
            current.forEach((c) => saveCandidatoFirestore(c));
            return current;
          }
          return [];
        });
      } else {
        setCandidatos([]);
      }
    }), dataScope);

    const unsubscribeProp = subscribePropietarios(conDatos<Propietario[]>('propietarios', (data) => {
      if (data && data.length > 0) {
        setPropietarios(data);
      }
    }), dataScope);

    const unsubscribeSol = subscribeSolicitudes((data) => {
      if (data && data.length > 0) {
        setSolicitudes(data);
      } else {
        setSolicitudes([]);
      }
    }, dataScope);

    const unsubscribeInv = subscribeInvitaciones(conDatos<InvitacionVisita[]>('invitaciones', (data) => {
      if (data && data.length > 0) {
        setInvitaciones(data);
      } else {
        setInvitaciones([]);
      }
    }), dataScope);

    const unsubscribeSlot = subscribeVisitSlots(conDatos<VisitSlot[]>('slots_visita', (data) => {
      if (data && data.length > 0) {
        setSlots(data);
      } else {
        setSlots([]);
      }
    }), dataScope);

    const unsubscribeDoc = subscribeSolicitudesDoc((data) => {
      if (data && data.length > 0) {
        setSolicitudesDoc(data);
      } else {
        setSolicitudesDoc([]);
      }
      if (data && data.length > 0) {
        setCandidatos((currentCandidates) => {
          let updatedList = [...currentCandidates];
          data.forEach((solDoc) => {
            const { updatedCandidates } = syncCandidateWithSolicitudDoc(solDoc, updatedList);
            updatedList = updatedCandidates;
          });
          return updatedList;
        });

        setSelectedCandidateForModal((prev) => {
          if (!prev) return null;
          const matchingSol = data.find(
            (s) =>
              s.candidatoId === prev.id ||
              (s.candidatoNombre && prev.nombre && s.candidatoNombre.trim().toLowerCase() === prev.nombre.trim().toLowerCase()) ||
              (s.candidatoTelefono && prev.telefono && s.candidatoTelefono.replace(/\s+/g, '') === prev.telefono.replace(/\s+/g, ''))
          );
          if (matchingSol) {
            const { targetCand } = syncCandidateWithSolicitudDoc(matchingSol, [prev]);
            return targetCand || prev;
          }
          return prev;
        });

        setSelectedSolicitudDocForDetail((prev) => {
          if (!prev) return null;
          const fresh = data.find((s) => s.id === prev.id || s.token === prev.token);
          return fresh || prev;
        });
      }
    }, dataScope);

    const unsubscribeEnlacesHook = subscribeEnlacesRegistro(conDatos<EnlaceRegistro[]>('enlaces_registro', (data) => {
      setEnlacesRegistro(data);
    }), currentUser);

    const unsubscribeContratos = subscribeContratos(conDatos<ContratoFormalizacion[]>('contratos', (data) => {
      if (data && data.length > 0) {
        setContratos(data);
      }
    }), dataScope);

    // FASE 2.0: gastos acotados por propietario (profesionales no reciben nada).
    const unsubscribeGastos = subscribeGastos(conDatos<Gasto[]>('gastos', (data) => {
      setGastos(Array.isArray(data) ? data : []);
    }), dataScope);

    // FASE 2.2: plantillas recurrentes con el mismo ámbito.
    const unsubscribeRecurrentes = subscribeGastosRecurrentes(conDatos<GastoRecurrente[]>('gastos_recurrentes', (data) => {
      setGastosRecurrentes(Array.isArray(data) ? data : []);
    }), dataScope);

    // FASE 2.3: préstamos/hipotecas con el mismo ámbito.
    const unsubscribePrestamos = subscribePrestamos(conDatos<Prestamo[]>('prestamos', (data) => {
      setPrestamos(Array.isArray(data) ? data : []);
    }), dataScope);

    // FASE 3.0: expedientes de recomercialización con el mismo ámbito.
    const unsubscribeExpedientes = subscribeExpedientesRecomercializacion(conDatos<ExpedienteRecomercializacion[]>('expedientes_recomercializacion', (data) => {
      setExpedientesRecomerc(Array.isArray(data) ? data : []);
    }), dataScope);

    // PORTAL PROPIETARIO: incidencias acotadas por propietario (mismo `where` que exigen las reglas).
    const unsubscribeIncidencias = subscribeIncidencias(conDatos<Incidencia[]>('incidencias', (data) => {
      setIncidencias(Array.isArray(data) ? data : []);
    }), dataScope);

    // FASE 3.6: directorio de inmobiliarias (bolsa común) con RFPs y leads acotados por propietario.
    const unsubscribeInmobiliarias = subscribeInmobiliarias(conDatos<InmobiliariaDirectorio[]>('inmobiliarias', (data) => {
      setInmobiliariasDirectorio(Array.isArray(data) ? data : []);
    }), dataScope);
    const unsubscribePropuestas = subscribePropuestasInmobiliaria((data) => {
      setPropuestasInmobiliaria(Array.isArray(data) ? data : []);
    }, dataScope);
    const unsubscribeLeads = subscribeLeadsInmobiliarios((data) => {
      setLeadsInmobiliarios(Array.isArray(data) ? data : []);
    }, dataScope);

    const unsubscribeProfesionalesHook = subscribeProfesionales(conDatos<Profesional[]>('profesionales', (data) => {
      setProfesionales(data);
    }), dataScope);

    let unsubscribeMorosidadExp: (() => void) | undefined;
    let unsubscribeMorosidadCmp: (() => void) | undefined;
    let unsubscribeMorosidadPol: (() => void) | undefined;
    let unsubscribeMorosidadResumen: (() => void) | undefined;

    // BLOQUE B — Tesorería (2026-09-20): liquidaciones, gastos de tesorería,
    // órdenes de pago, ficheros SEPA, mandatos y trabajos (importación de gastos).
    // La auditoría de tesorería se escribe en audit_logs (canal de auditoría
    // canónico); el envío de notificaciones usa el dispatcher GAP 1 vía el
    // adaptador eventoTesoreriaAEventoNotificacion (repositorio GAP 1 pendiente).
    if (currentUser) {
      configurarAuditWriter((accion, descripcion, detalles) => {
        void saveAuditLogFirestore({
          usuarioId: currentUser.id,
          usuarioEmail: currentUser.email,
          usuarioNombre: currentUser.nombre,
          accion,
          descripcion,
          entidadAfectada: 'modulo',
          idAfectado: String(detalles.entidadId || 'tesoreria'),
          resultado: 'EXITO',
          detalles,
        });
      });
    }
    const unsubscribeTesoreriaLiq = subscribeLiquidaciones(conDatos<LiquidacionPropietario[]>('liquidaciones', (data) => setTesoreriaLiquidaciones(data || [])), currentUser);
    const unsubscribeTesoreriaGastos = subscribeGastosTesoreria(conDatos<GastoInmueble[]>('tesoreria_gastos', (data) => setTesoreriaGastos(data || [])), currentUser);
    const unsubscribeTesoreriaOrdenes = subscribeOrdenesPago(conDatos<OrdenPago[]>('ordenes_pago', (data) => setTesoreriaOrdenesPago(data || [])), currentUser);
    const unsubscribeTesoreriaFicheros = subscribeFicherosSepa((data) => setTesoreriaFicherosSepa(data || []), currentUser);
    const unsubscribeTesoreriaMandatos = subscribeMandatosSepa((data) => setTesoreriaMandatosSepa(data || []), currentUser);
    const unsubscribeTesoreriaTrabajos = subscribeTrabajosProfesionales((data) => setTesoreriaTrabajos(data || []), dataScope);
    // Puente GAP 6 → Tesorería: espejo de sesión de movimientos y propuestas
    const unsubscribeTesoreriaMovSesion = suscribirMovimientosSesion((data) => setTesoreriaSesionConciliacion(data));

    // BLOQUE C — Morosidad: solo el master puede listar expedientes/compromisos/políticas
    // (`allow get, list: if isMasterAdmin()` en §32–§36); el propietario solo lee
    // el espejo recortado (`morosidad_resumen_propietario`).
    if (esUsuarioMaster(currentUser)) {
      unsubscribeMorosidadExp = subscribeExpedientesMorosidad(conDatos<ExpedienteMorosidad[]>('morosidad', (data) => setMorosidadExpedientes(data || [])), null, currentUser);
      unsubscribeMorosidadCmp = subscribeCompromisosMorosidad(conDatos<CompromisoPago[]>('morosidad', (data) => setMorosidadCompromisos(data || [])), null, currentUser);
      unsubscribeMorosidadPol = subscribePoliticasMorosidad(conDatos<PoliticaMorosidad[]>('morosidad', (data) => setMorosidadPoliticas(data || [])), currentUser);
    } else if (currentUser.tipoPerfil === 'PROPIETARIO' && currentUser.propietarioId) {
      unsubscribeMorosidadResumen = subscribeResumenMorosidadPropietario(
        currentUser.propietarioId,
        conDatos<ResumenMorosidadPropietario[]>('morosidad', (data) => setMorosidadResumenPropietario(data || []))
      );
    }

    // D3 (§9): la consulta va acotada por `inmuebleId` con el ámbito de la
    // sesión (`dataScope`); sin él, PROPIETARIO/profesional pedirían la
    // colección completa y las reglas la deniegan.
    const unsubscribeSolicitudesSeguro = subscribeSolicitudesSeguro(conDatos<SolicitudSeguroImpago[]>('solicitudes_seguro', (data) => {
      if (data && data.length > 0) {
        setSolicitudesSeguro(data);
      } else if (currentUser.tipoPerfil !== 'ADMINISTRADOR') {
        setSolicitudesSeguro([]);
      }
    }), dataScope);

    const unsubscribePolizas = subscribePolizasSeguras((data) => {
      setPolizasSeguros(Array.isArray(data) ? data : []);
    }, dataScope);

    let unsubscribeAseguradoras: (() => void) | undefined;
    let unsubscribeGmail: (() => void) | undefined;
    let unsubscribeUsuariosHook: (() => void) | undefined;
    let unsubscribeAuditHook: (() => void) | undefined;

    if (currentUser.tipoPerfil === 'ADMINISTRADOR' || currentUser.tipoPerfil === 'PROPIETARIO') {
      unsubscribeAseguradoras = subscribeAseguradoras(conDatos<ConfiguracionAseguradora[]>('aseguradoras', (data) => {
        setAseguradoras(data || []);
      }));
    }

    if (currentUser.tipoPerfil === 'ADMINISTRADOR') {
      unsubscribeGmail = subscribeGmailConfig(conDatos<GmailIntegracionConfig>('gmail_config', (data) => {
        if (data) setGmailConfig(data);
      }));
    }

    if (esUsuarioMaster(currentUser)) {
      unsubscribeUsuariosHook = subscribeUsuarios(conDatos<UsuarioApp[]>('usuarios', (data) => {
        setUsuarios(data);
        setCurrentUser((current) => {
          if (!current) return null;
          const fresh = data.find((u) => u.id === current.id || (current.authUid && u.authUid === current.authUid));
          if (fresh) {
            if (fresh.estado === 'BLOQUEADO' || fresh.estado === 'INACTIVO') {
              logoutUser();
              return null;
            }
            return fresh;
          }
          return current;
        });
      }), currentUser);

      unsubscribeAuditHook = subscribeAuditLogs(conDatos<AuditLog[]>('audit_logs', (data) => {
        setAuditLogs(data);
      }), currentUser);
    }

    return () => {
      unsubscribeInm();
      unsubscribeCand();
      unsubscribeProp();
      unsubscribeSol();
      unsubscribeInv();
      unsubscribeSlot();
      unsubscribeDoc();
      unsubscribeEnlacesHook();
      unsubscribeContratos();
      unsubscribeGastos();
      unsubscribeRecurrentes();
      unsubscribePrestamos();
      unsubscribeExpedientes();
      unsubscribeIncidencias();
      unsubscribeInmobiliarias();
      unsubscribePropuestas();
      unsubscribeLeads();
      unsubscribeProfesionalesHook();
      unsubscribeTesoreriaLiq();
      unsubscribeTesoreriaGastos();
      unsubscribeTesoreriaOrdenes();
      unsubscribeTesoreriaFicheros();
      unsubscribeTesoreriaMandatos();
      unsubscribeTesoreriaTrabajos();
      unsubscribeTesoreriaMovSesion();
      configurarAuditWriter(null);
      unsubscribeSolicitudesSeguro();
      unsubscribePolizas();
      if (unsubscribeAseguradoras) unsubscribeAseguradoras();
      if (unsubscribeGmail) unsubscribeGmail();
      if (unsubscribeUsuariosHook) unsubscribeUsuariosHook();
      if (unsubscribeAuditHook) unsubscribeAuditHook();
      if (unsubscribeMorosidadExp) unsubscribeMorosidadExp();
      if (unsubscribeMorosidadCmp) unsubscribeMorosidadCmp();
      if (unsubscribeMorosidadPol) unsubscribeMorosidadPol();
      if (unsubscribeMorosidadResumen) unsubscribeMorosidadResumen();
    };
  }, [currentUser?.id, currentUser?.tipoPerfil, claveInmueblesParcialesGestionados, intentoLecturas]);

  // Ref to track candidate questionnaires currently being auto-analyzed
  const autoAnalyzingSetRef = React.useRef<Set<string>>(new Set());

  // Ref para evitar reescrituras innecesarias al materializar el calendario de cobros.
  // Clave: contrato.id -> firma (día actual + nº periodos + nº retrasados + último periodo).
  const cobrosEnsureRef = React.useRef<Map<string, string>>(new Map());
  const reconcilAnualRef = React.useRef<Set<string>>(new Set());
  const recuperacionRsRef = React.useRef<Set<string>>(new Set());

  // Reconciliación automática e idempotente para contratos ya persistidos que tengan un
  // ingreso anualizado de RentaSync («Alquiler año completo») junto con cuotas mensuales
  // autogeneradas en la misma vivienda y año.
  useEffect(() => {
    if (!currentUser || scopedContratos.length === 0) return;
    const firmaGlobal = scopedContratos
      .map((c) => {
        const cobros = c.registroCobros ?? [];
        const importados = cobros.filter((cb) => (cb.observaciones || '').includes('Importado desde RentaSync')).length;
        const anulados = cobros.filter((cb) => cb.estado === 'ANULADO').length;
        return `${c.id}:${cobros.length}:${importados}:${anulados}`;
      })
      .sort()
      .join('|');
    if (reconcilAnualRef.current.has(firmaGlobal)) return;
    reconcilAnualRef.current.add(firmaGlobal);

    const { contratosModificados } = reconciliarCobrosAnualizadosImportados(scopedContratos);
    if (contratosModificados.length === 0) return;

    const modificadosPorId = new Map(contratosModificados.map((c) => [c.id, c]));
    contratosModificados.forEach((ctrMod) => {
      saveContratoFirestore(ctrMod);
    });
    setContratos((prev) => prev.map((c) => modificadosPorId.get(c.id) ?? c));
  }, [currentUser, scopedContratos]);

  // Recuperación segura (1 vez por contrato afectado) si algún contrato `ctr_rs_*` perdió
  // su apunte anual importado de RentaSync antes del parche de `cobrosEngine` (p. ej. CL ESPAÑOLA VICAR).
  useEffect(() => {
    if (!currentUser || scopedContratos.length === 0 || scopedInmuebles.length === 0) return;
    const hayOtrosImportadosRs = scopedContratos.some(
      (c) =>
        c.id.startsWith('ctr_rs_') &&
        (c.registroCobros ?? []).some((cb) => (cb.observaciones || '').includes('Importado desde RentaSync'))
    );
    if (!hayOtrosImportadosRs) return;

    const candidatosAReparar = scopedContratos.filter(
      (c) =>
        c.id.startsWith('ctr_rs_') &&
        !(c.registroCobros ?? []).some((cb) => (cb.observaciones || '').includes('Importado desde RentaSync'))
    );
    if (candidatosAReparar.length === 0) return;

    const firmaRecup = `${currentUser.id}::${candidatosAReparar.map((c) => c.id).sort().join('|')}`;
    if (recuperacionRsRef.current.has(firmaRecup)) return;
    recuperacionRsRef.current.add(firmaRecup);

    let cancelado = false;
    (async () => {
      try {
        const resp = await fetch('/assets/aistudio/gastos_e_ingresos_Todos_Inmuebles_Todas_Anualidades_2026-12-14_57493df0.json');
        if (!resp.ok || cancelado) return;
        const textoMov = await resp.text();
        if (cancelado) return;
        const { contratosModificados } = repararContratosRentasyncSinApunteAnual({
          contratos: scopedContratos,
          inmuebles: scopedInmuebles,
          textoJsonMovimientos: textoMov,
          fechaHoyISO: new Date().toISOString().slice(0, 10),
        });
        if (cancelado || contratosModificados.length === 0) return;
        const modificadosPorId = new Map(contratosModificados.map((c) => [c.id, c]));
        for (const ctrMod of contratosModificados) {
          await saveContratoFirestore(ctrMod);
        }
        if (!cancelado) {
          setContratos((prev) => prev.map((c) => modificadosPorId.get(c.id) ?? c));
        }
      } catch {
        // Silencioso: nunca bloquea la carga si no existe el asset o no aplica.
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [currentUser, scopedContratos, scopedInmuebles]);

  // Fases 1.1 y 1.3 — Materializa el calendario de cobros y sincroniza estados por fecha.
  // Para cada contrato visible: se generan los periodos que falten y se pasa a RETRASADO
  // de forma automática (con trazabilidad) toda mensualidad PENDIENTE vencida más el margen
  // de cortesía. No se tocan RECIBIDO/VERIFICADO/INCIDENCIA ni los datos ya registrados.
  useEffect(() => {
    if (!currentUser) return;
    const hoy = new Date();

    scopedContratos.forEach((contrato) => {
      const sincro = actualizarEstadosVencimiento(contrato, hoy);
      if (sincro.periodos.length === 0) return;

      const retrasados = sincro.periodos.filter((p) => p.estado === 'RETRASADO').length;
      const firma = `${hoy.toISOString().slice(0, 10)}|${sincro.periodos.length}|${retrasados}|${sincro.periodos[sincro.periodos.length - 1].periodoMesAnio}`;
      if (cobrosEnsureRef.current.get(contrato.id) === firma) return;
      cobrosEnsureRef.current.set(contrato.id, firma);

      if (sincro.necesitaGuardado) {
        saveContratoFirestore(sincro.contratoActualizado);
        setContratos((prev) =>
          prev.map((c) => (c.id === sincro.contratoActualizado.id ? sincro.contratoActualizado : c))
        );
      }
    });
  }, [currentUser, scopedContratos]);

  // FASE 2.2 — Materializa automáticamente los apuntes pendientes de las
  // plantillas recurrentes (hasta el mes en curso). Es idempotente: los IDs son
  // deterministas y nunca se pisan pagos/ediciones de apuntes ya existentes.
  const recurrentesGenRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!currentUser || scopedRecurrentes.length === 0) return;
    const firma = scopedRecurrentes
      .map((r) => `${r.id}:${r.activo ? 1 : 0}:${r.ultimoPeriodoGenerado || ''}`)
      .sort()
      .join('|');
    if (recurrentesGenRef.current.has(firma)) return;

    const { gastos: nuevos, plantillasActualizadas } = generarGastosRecurrentes(
      scopedRecurrentes,
      scopedGastos
    );
    if (nuevos.length === 0) {
      recurrentesGenRef.current.add(firma);
      return;
    }
    recurrentesGenRef.current.add(firma);

    (async () => {
      for (const g of nuevos) {
        setGastos((prev) => (prev.some((x) => x.id === g.id) ? prev : [g, ...prev]));
        await saveGastoFirestore(g);
      }
      for (const r of plantillasActualizadas) {
        setGastosRecurrentes((prev) => prev.map((x) => (x.id === r.id ? r : x)));
        await saveGastoRecurrenteFirestore(r);
      }
    })();
  }, [currentUser, scopedRecurrentes, scopedGastos]);

  // FASE 2.3 — Cuando un recibo de CUOTA_HIPOTECARIA procede de la plantilla
  // vinculada a un préstamo, desglosa automáticamente capital e intereses según
  // su cuadro de amortización. Solo rellena recibos sin desglose (no pisa
  // ediciones manuales).
  const prestamosSplitRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!currentUser || scopedPrestamos.length === 0) return;
    const pendientes: Gasto[] = [];
    scopedPrestamos.forEach((p) => {
      if (!p.gastoRecurrenteId || !p.activo) return;
      scopedGastos.forEach((g) => {
        if (
          g.creadoPorId === p.gastoRecurrenteId &&
          g.tipo === 'FINANCIACION' &&
          g.periodoMesAnio &&
          g.intereses === undefined &&
          g.capitalAmortizado === undefined &&
          !prestamosSplitRef.current.has(g.id)
        ) {
          const split = cuotaDelPeriodo(p, g.periodoMesAnio);
          if (split) {
            prestamosSplitRef.current.add(g.id);
            // El importe del recibo se ajusta al cuadro (carencia: sólo intereses;
            // mes con amortización anticipada: incluye esa salida de caja).
            pendientes.push({
              ...g,
              importe: split.cuota,
              capitalAmortizado: split.capital,
              intereses: split.intereses,
            });
          }
        }
      });
    });
    pendientes.forEach((g) => {
      setGastos((prev) => prev.map((x) => (x.id === g.id ? g : x)));
      saveGastoFirestore(g);
    });
  }, [currentUser, scopedPrestamos, scopedGastos]);

  // Auto-analyze any candidate questionnaire that is completed but missing AI analysis
  useEffect(() => {
    if (candidatos.length > 0) {
      candidatos.forEach((cand) => {
        if (
          cand.cuestionarioIncidencias?.completado &&
          cand.cuestionarioIncidencias?.respuestas &&
          cand.cuestionarioIncidencias.respuestas.length > 0 &&
          !cand.cuestionarioIncidencias?.analisisIa &&
          !autoAnalyzingSetRef.current.has(cand.id)
        ) {
          autoAnalyzingSetRef.current.add(cand.id);
          handleRunAiAnalysisQuestionnaire(
            cand.id,
            cand.cuestionarioIncidencias.respuestas,
            cand.cuestionarioIncidencias.informacionAdicional,
            cand.nombre
          );
        }
      });
    }
  }, [candidatos]);

  // Handler to update candidate token
  const handleUpdateCandidateToken = (candidateId: string, newToken: string) => {
    setCandidatos((prev) =>
      prev.map((c) => {
        if (c.id === candidateId) {
          const updated = { ...c, cuestionarioToken: newToken };
          saveCandidatoFirestore(updated);
          return updated;
        }
        return c;
      })
    );
    if (candidateForEnviarModal && candidateForEnviarModal.id === candidateId) {
      setCandidateForEnviarModal((prev) => (prev ? { ...prev, cuestionarioToken: newToken } : null));
    }
  };

  // Handler to update candidate questionnaire from public view
  const handlePublicQuestionnaireSubmit = async (
    candidatoId: string,
    updatedCandidateData: Partial<Candidato>,
    respuestas: RespuestaIncidencia[],
    informacionAdicional: string
  ) => {
    const currentCandidate = candidatos.find((c) => c.id === candidatoId);
    const candidateName = updatedCandidateData.nombre || currentCandidate?.nombre || 'Candidato';

    setCandidatos((prev) =>
      prev.map((c) => {
        if (c.id === candidatoId) {
          const updated: Candidato = {
            ...c,
            ...updatedCandidateData,
            estado: 'analizado',
            cuestionarioIncidencias: {
              ...c.cuestionarioIncidencias,
              completado: true,
              fechaCompletado: new Date().toISOString(),
              numRespuestas: respuestas.length,
              totalPreguntas: 12,
              respuestas,
              informacionAdicional,
            },
          };
          saveCandidatoFirestore(updated);
          return updated;
        }
        return c;
      })
    );

    if (selectedCandidateForModal && selectedCandidateForModal.id === candidatoId) {
      setSelectedCandidateForModal((prev) =>
        prev
          ? {
              ...prev,
              ...updatedCandidateData,
              estado: 'analizado',
              cuestionarioIncidencias: {
                ...prev.cuestionarioIncidencias,
                completado: true,
                fechaCompletado: new Date().toISOString(),
                numRespuestas: respuestas.length,
                totalPreguntas: 12,
                respuestas,
                informacionAdicional,
              },
            }
          : null
      );
    }

    // Automatically trigger AI analysis
    await handleRunAiAnalysisQuestionnaire(candidatoId, respuestas, informacionAdicional, candidateName);
  };

  // Handler to update candidate questionnaire
  const handleUpdateCandidatoQuestionnaire = async (
    candidatoId: string,
    respuestas: RespuestaIncidencia[],
    informacionAdicional: string
  ) => {
    const currentCandidate = candidatos.find((c) => c.id === candidatoId);
    const candidateName = currentCandidate?.nombre || 'Candidato';

    setCandidatos((prev) =>
      prev.map((c) => {
        if (c.id === candidatoId) {
          const updated: Candidato = {
            ...c,
            cuestionarioIncidencias: {
              ...c.cuestionarioIncidencias,
              completado: true,
              fechaCompletado: new Date().toISOString(),
              numRespuestas: respuestas.length,
              totalPreguntas: 12,
              respuestas,
              informacionAdicional,
            },
          };
          saveCandidatoFirestore(updated);
          return updated;
        }
        return c;
      })
    );

    if (selectedCandidateForModal && selectedCandidateForModal.id === candidatoId) {
      setSelectedCandidateForModal((prev) =>
        prev
          ? {
              ...prev,
              cuestionarioIncidencias: {
                ...prev.cuestionarioIncidencias,
                completado: true,
                fechaCompletado: new Date().toISOString(),
                numRespuestas: respuestas.length,
                totalPreguntas: 12,
                respuestas,
                informacionAdicional,
              },
            }
          : null
      );
    }

    // Automatically run AI analysis
    await handleRunAiAnalysisQuestionnaire(candidatoId, respuestas, informacionAdicional, candidateName);
  };

  // Add candidate handler
  // DELTA-C (invitaciones/candidatos): alta con defensa local contra
  // duplicados por id y contador seguro ante valor inexistente/null
  // (ver src/lib/invitacionesCandidatos.ts). Defensas de estado local:
  // no son idempotencia transaccional.
  // Helper para estampar `propietarioId` coherente con el inmueble (exigido por las reglas de Firestore).
  const resolverPropietarioIdDeInmueble = (inmuebleId?: string, actual?: string): string | undefined => {
    const inm = inmuebleId ? inmuebles.find((i) => i.id === inmuebleId) : undefined;
    return inm?.propietarioId || inm?.propietarioPrincipalId || actual || currentUser?.propietarioId || undefined;
  };

  const handleAddCandidato = (newCand: Candidato) => {
    const propietarioId = resolverPropietarioIdDeInmueble(newCand.inmuebleId, newCand.propietarioId);
    const candConAmbito: Candidato = propietarioId ? { ...newCand, propietarioId } : newCand;
    const plan = planificarAltaCandidato(candidatos, inmuebles, candConAmbito);
    setCandidatos(plan.candidatos);
    const tareas: Array<() => unknown> = [() => saveCandidatoFirestore(candConAmbito)];
    if (plan.inmuebleAPersistir) {
      const inmuebleActualizado = plan.inmuebleAPersistir;
      setInmuebles(plan.inmuebles);
      tareas.push(() => saveInmuebleFirestore(inmuebleActualizado));
    }
    // UX-2 §6: `persistirMejorEsfuerzo` devuelve los errores; ya no se descartan
    // con `void`: un fallo de guardado deja de ser invisible para la persona usuaria.
    void persistirMejorEsfuerzo(tareas).then(({ errores }) =>
      ejecutarOperacion({
        accion: () => {
          if (errores.length > 0) {
            // El canal de UX-2 conserva la incidencia técnica; la interfaz sólo muestra el mensaje simple.
            reportarResultadoGuardado('candidatos', false, errores[0]);
            throw errores[0];
          }
          return true;
        },
        mensajeExito: 'Candidato guardado correctamente.',
        mensajeError: 'No se ha podido guardar el candidato.',
        origenesDatos: ['candidatos'],
      })
    );
  };

  // Update candidate status handler
  const handleUpdateStatus = (candidateId: string, newStatus: CandidateStatus) => {
    let updatedCandObj: Candidato | undefined;
    setCandidatos((prev) =>
      prev.map((c) => {
        if (c.id === candidateId) {
          const updated = { ...c, estado: newStatus };
          updatedCandObj = updated;
          saveCandidatoFirestore(updated);
          return updated;
        }
        return c;
      })
    );

    if (selectedCandidateForModal && selectedCandidateForModal.id === candidateId) {
      setSelectedCandidateForModal((prev) => (prev ? { ...prev, estado: newStatus } : null));
    }

    // Auto-create visit invitation if candidate is preselected
    if (newStatus === 'preseleccionado') {
      const cand = updatedCandObj || candidatos.find((c) => c.id === candidateId);
      if (cand) {
        const existingInv = invitaciones.find((i) => i.candidateId === candidateId);
        if (!existingInv) {
          const sol = solicitudes.find((s) => s.candidatoId === cand.id);
          const tokenVal = cand.cuestionarioToken || `vst-${cand.id}-${Math.random().toString(36).substring(2, 7)}`;
          const newInv: InvitacionVisita = {
            id: `inv-${cand.id}`,
            token: tokenVal,
            candidateId: cand.id,
            candidateNombre: cand.nombre,
            candidateTelefono: cand.telefono,
            candidateEmail: cand.email,
            inmuebleId: cand.inmuebleId,
            propietarioId: resolverPropietarioIdDeInmueble(cand.inmuebleId, cand.propietarioId),
            inmuebleNombre: cand.inmuebleNombre || 'Inmueble',
            inmueblePrecio: sol?.inmueblePrecio || 900,
            inmuebleCiudad: sol?.inmuebleCiudad || 'Ciudad',
            solicitudEstado: sol?.estado || 'DOCUMENTACIÓN COMPLETA',
            cuestionarioCompletado: !!cand.cuestionarioIncidencias?.completado,
            scoreSolvencia: cand.scoreEstimado || sol?.scoreSolvencia || 80,
            perfilOperativo: sol?.perfilOperativo || 80,
            status: 'PENDIENTE DE ENVIAR',
            fechaPreseleccion: new Date().toISOString().split('T')[0],
            createdAt: new Date().toISOString(),
          };
          handleSaveInvitacion(newInv);
        }
      }
    }
  };

  // Save / Update invitation handler
  // DELTA-C (invitaciones/candidatos): al guardar la invitación, el candidato
  // en estado `nuevo` pasa explícitamente a `preseleccionado` (sólo desde
  // `nuevo`; otros estados se respetan). Persistencia best-effort: si falla,
  // el estado local ya coherente no se revierte (no es transaccional).
  const handleSaveInvitacion = (inv: InvitacionVisita) => {
    const propietarioId = resolverPropietarioIdDeInmueble(inv.inmuebleId, inv.propietarioId);
    const invConAmbito: InvitacionVisita = propietarioId ? { ...inv, propietarioId } : inv;
    const plan = planificarGuardadoInvitacion(invitaciones, candidatos, invConAmbito);
    setInvitaciones(plan.invitaciones);
    const tareas: Array<() => unknown> = [() => saveInvitacionFirestore(invConAmbito)];
    if (plan.candidatoAPersistir) {
      const candidatoActualizado = plan.candidatoAPersistir;
      setCandidatos(plan.candidatos);
      tareas.push(() => saveCandidatoFirestore(candidatoActualizado));
    }
    // UX-2 §6: idem en el alta/edición de invitaciones.
    void persistirMejorEsfuerzo(tareas).then(({ errores }) =>
      ejecutarOperacion({
        accion: () => {
          if (errores.length > 0) {
            reportarResultadoGuardado('invitaciones', false, errores[0]);
            throw errores[0];
          }
          return true;
        },
        mensajeExito: 'Invitación guardada correctamente.',
        mensajeError: 'No se ha podido guardar la invitación.',
        origenesDatos: ['invitaciones'],
      })
    );
  };

  // Save / Update visit slot handler
  const handleSaveVisitSlot = (slot: VisitSlot) => {
    const propietarioId = resolverPropietarioIdDeInmueble(slot.inmuebleId, slot.propietarioId);
    const slotConAmbito: VisitSlot = propietarioId ? { ...slot, propietarioId } : slot;
    setSlots((prev) => {
      const idx = prev.findIndex((s) => s.id === slotConAmbito.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = slotConAmbito;
        return next;
      }
      return [...prev, slotConAmbito];
    });
    saveVisitSlotFirestore(slotConAmbito);
  };

  // Update candidate analyzed documents handler
  const handleUpdateCandidateDocs = (
    candidateId: string,
    docs: any[],
    updatedCandidateData?: Partial<Candidato>
  ) => {
    setCandidatos((prev) =>
      prev.map((c) => {
        if (c.id === candidateId) {
          const updated = {
            ...c,
            ...updatedCandidateData,
            documentosAnalizados: docs,
          };
          saveCandidatoFirestore(updated);
          return updated;
        }
        return c;
      })
    );

    if (selectedCandidateForModal && selectedCandidateForModal.id === candidateId) {
      setSelectedCandidateForModal((prev) =>
        prev
          ? {
              ...prev,
              ...updatedCandidateData,
              documentosAnalizados: docs,
            }
          : null
      );
    }
  };

  // Handle generating/opening Smart Candidate Report
  const handleOpenOrGenerateReport = (cand: Candidato, forceRegenerate: boolean = false) => {
    const property = inmuebles.find((i) => i.id === cand.inmuebleId);

    let reportToView: InformeInteligente;
    let updatedCand = { ...cand };

    if (!forceRegenerate && cand.ultimoInforme) {
      reportToView = cand.ultimoInforme;
    } else {
      // Generate fresh report
      const newReport = generarInformeInteligente(cand, property);
      const updatedHistory = [newReport, ...(cand.informesHistorico || [])];
      
      updatedCand = {
        ...cand,
        informesHistorico: updatedHistory,
        ultimoInforme: newReport,
      };

      // Save updated candidate in state and Firestore
      setCandidatos((prev) =>
        prev.map((c) => (c.id === cand.id ? updatedCand : c))
      );
      saveCandidatoFirestore(updatedCand);

      if (selectedCandidateForModal && selectedCandidateForModal.id === cand.id) {
        setSelectedCandidateForModal(updatedCand);
      }

      reportToView = newReport;
    }

    setSelectedCandidateForReport(updatedCand);
    setActiveReport(reportToView);
  };

  // Delete candidate handler
  const handleDeleteCandidato = (candidateId: string) => {
    // 1. Free any visit slots booked by this candidate
    const candidateInvitations = invitaciones.filter((inv) => inv.candidateId === candidateId);
    const candidateInvIds = new Set(candidateInvitations.map((inv) => inv.id));

    const slotsToUpdate = slots.filter(
      (s) => s.reservaCandidateId === candidateId || (s.reservaInvitationId && candidateInvIds.has(s.reservaInvitationId))
    );

    if (slotsToUpdate.length > 0) {
      slotsToUpdate.forEach((slot) => {
        const freedSlot: VisitSlot = {
          ...slot,
          disponible: true,
          reservaCandidateId: undefined,
          reservaCandidateNombre: undefined,
          reservaInvitationId: undefined,
        };
        saveVisitSlotFirestore(freedSlot);
      });

      setSlots((prev) =>
        prev.map((s) => {
          if (s.reservaCandidateId === candidateId || (s.reservaInvitationId && candidateInvIds.has(s.reservaInvitationId))) {
            return {
              ...s,
              disponible: true,
              reservaCandidateId: undefined,
              reservaCandidateNombre: undefined,
              reservaInvitationId: undefined,
            };
          }
          return s;
        })
      );
    }

    // 2. Delete candidate's invitations
    candidateInvitations.forEach((inv) => {
      deleteInvitacionFirestore(inv.id);
    });
    setInvitaciones((prev) => prev.filter((inv) => inv.candidateId !== candidateId));

    // 3. Delete candidate
    setCandidatos((prev) => prev.filter((c) => c.id !== candidateId));
    deleteCandidatoFirestore(candidateId);

    if (selectedCandidateForModal?.id === candidateId) {
      setSelectedCandidateForModal(null);
    }
    if (selectedCandidateForReport?.id === candidateId) {
      setSelectedCandidateForReport(null);
      setActiveReport(null);
    }
  };

  // Purga coordinada RGPD de un candidato no seleccionado y sus registros asociados.
  const handlePurgarCandidatoRGPD = async (candidateId: string, relaciones: RelacionesCandidato) => {
    for (const solId of relaciones.solicitudesIds) {
      await deleteSolicitudFirestore(solId);
    }
    if (relaciones.solicitudesIds.length > 0) {
      const ids = new Set(relaciones.solicitudesIds);
      setSolicitudes((prev) => prev.filter((s) => !ids.has(s.id)));
    }

    for (const docId of relaciones.solicitudesDocIds) {
      await deleteSolicitudDocFirestore(docId);
    }
    if (relaciones.solicitudesDocIds.length > 0) {
      const ids = new Set(relaciones.solicitudesDocIds);
      setSolicitudesDoc((prev) => prev.filter((s) => !ids.has(s.id)));
    }

    for (const segId of relaciones.solicitudesSeguroIds) {
      await deleteSolicitudSeguroFirestore(segId);
    }
    if (relaciones.solicitudesSeguroIds.length > 0) {
      const ids = new Set(relaciones.solicitudesSeguroIds);
      setSolicitudesSeguro((prev) => prev.filter((s) => !ids.has(s.id)));
    }

    handleDeleteCandidato(candidateId);
  };

  /**
   * Baja patrimonial del inmueble (sustituye al borrado físico).
   *
   * Orden estricto de la operación — es lo que elimina el bug de producción:
   *  1. se pide la baja a Firestore (`update` del estado patrimonial; NUNCA `delete`);
   *  2. si falla: no se toca el estado ni la caché, se informa y se puede reintentar;
   *  3. sólo si la persistencia confirma, se actualiza el estado con el parche
   *     EXACTO que quedó guardado y se registra la auditoría.
   *
   * Los candidatos vinculados NO se reasignan: el inmueble sigue existiendo
   * (queda en el histórico con todas sus referencias).
   */
  const handleBajaInmueble = async (inmueble: Inmueble, solicitud: SolicitudBaja): Promise<boolean> => {
    const previo = inmuebles.find((i) => i.id === inmueble.id) || inmueble;
    const resultado = await darDeBajaInmuebleFirestore(previo, solicitud, {
      actor: currentUser ? { id: currentUser.id, nombre: currentUser.nombre, email: currentUser.email } : null,
    });

    if (!resultado.ok) {
      // Transparencia UX-2: se registra el fallo real sin alterar los datos.
      reportarResultadoGuardado('inmuebles', false, resultado.error);
      avisarOperacion({
        tipo: 'error',
        mensaje: resultado.errorPermisos
          ? 'No tienes permiso para dar de baja este inmueble: no se ha cambiado nada.'
          : 'No se pudo dar de baja el inmueble. No se ha cambiado nada: puedes reintentarlo.',
      });
      return false;
    }

    // Persistencia confirmada: ahora sí cambia la vista (y sólo con el parche guardado).
    setInmuebles((prev) => aplicarBajaAlEstado(prev, previo.id, resultado));

    void registrarAuditoriaFirestore({
      usuarioId: currentUser?.id || 'system',
      usuarioEmail: currentUser?.email || 'sistema',
      usuarioNombre: currentUser?.nombre || currentUser?.email || 'sistema',
      accion: 'INMUEBLE_BAJA_PATRIMONIAL',
      descripcion: `Inmueble ${previo.id} dado de baja (${etiquetaMotivoBaja(solicitud.motivo)}). El inmueble y su histórico se conservan.`,
      entidadAfectada: 'inmueble',
      idAfectado: previo.id,
      resultado: 'EXITO',
      detalles: {
        motivo: solicitud.motivo,
        fechaEfectiva: solicitud.fecha,
        detalle: solicitud.detalle || null,
        estadoPatrimonial: resultado.parche?.estadoPatrimonial || null,
        estadoExplotacion: resultado.parche?.estadoExplotacion || null,
        publicacionRetirada: resultado.publicacion.retirada,
        portalesRetirados: resultado.publicacion.portales,
        propietarioId: previo.propietarioId || '',
        propietarioPrincipalId: previo.propietarioPrincipalId || '',
        propietarioSecundarioId: previo.propietarioSecundarioId || '',
      },
    });

    if (resultado.publicacion.aviso) {
      avisarOperacion({ tipo: 'info', mensaje: `Inmueble dado de baja. ${resultado.publicacion.aviso}` });
    } else {
      avisarOperacion({
        tipo: 'exito',
        mensaje: `Inmueble dado de baja (${etiquetaMotivoBaja(solicitud.motivo)}). Se conserva todo el histórico.`,
      });
    }
    return true;
  };

  // Add inmueble handler
  const handleAddInmueble = (newInmueble: Inmueble, titulares?: TitularesAltaInmueble) => {
    setInmuebles((prev) => [newInmueble, ...prev]);
    // UX-2 §6: el resultado de la persistencia no se descarta: si no se guardó,
    // se avisa (el estado optimista se conserva; la reversión es UX-3).
    void saveInmuebleFirestore(newInmueble).then(async (ok) => {
      reportarResultadoGuardado('inmuebles', ok);
      // N-TITULARES: el alta sólo asigna titulares que YA EXISTEN. Las titularidades
      // (`titularidades/{inmuebleId}__{propietarioId}` + índice `titularesIds`) se
      // escriben DESPUÉS de que el inmueble esté guardado (las Rules comprueban el
      // ámbito sobre el inmueble persistido) y en lote atómico por titular, de modo
      // que el índice nunca apunta a una titularidad inexistente. Un fallo se
      // informa desde la capa de datos y no se presenta como asignado.
      if (!ok || !titulares || titulares.titularesIds.length === 0) return;
      await asignarTitularesAlta({
        inmuebleId: newInmueble.id,
        titularesIds: titulares.titularesIds,
        // Nombres de TODOS los titulares que la persona ve (también los de su ámbito, que llegan por su
        // propia escucha y pueden no estar en `propietarios`): la titularidad guarda el nombre como instantánea.
        nombres: Object.fromEntries([...propietarios, ...titularesVisibles].map((p) => [p.id, p.nombre])),
        actor: { id: currentUser?.id, nombre: currentUser?.nombre },
        guardar: guardarTitularidad,
      });
    });
  };

  // Update inmueble handler
  const handleUpdateInmueble = (updatedInmueble: Inmueble) => {
    // D2 (§2): los cambios sensibles de titularidad son auditables — el
    // registro se escribe SOLO si la escritura tuvo éxito (save→boolean).
    const previoTitularidad = inmuebles.find((i) => i.id === updatedInmueble.id);
    setInmuebles((prev) => prev.map((i) => (i.id === updatedInmueble.id ? updatedInmueble : i)));
    void saveInmuebleFirestore(updatedInmueble).then((ok) => {
      if (!ok) reportarResultadoGuardado('inmuebles', false);
      if (!ok || !previoTitularidad) return;
      const diff = detectarCambioTitularidad(previoTitularidad, updatedInmueble);
      if (!diff.cambio) return;
      void registrarAuditoriaFirestore({
        usuarioId: currentUser?.id || 'system',
        usuarioEmail: currentUser?.email || 'sistema',
        usuarioNombre: currentUser?.nombre || currentUser?.email || 'sistema',
        accion: 'INMUEBLE_TITULARIDAD_CAMBIO',
        descripcion: `Titularidad del inmueble ${updatedInmueble.id} modificada (${diff.campos.join(', ')})`,
        entidadAfectada: 'inmueble',
        idAfectado: updatedInmueble.id,
        resultado: 'EXITO',
        detalles: { campos: diff.campos, antes: diff.antes, despues: diff.despues },
      });
    });
  };

  // Slot Handlers
  const handleDeleteSlot = (slotId: string) => {
    const slotToDelete = slots.find((s) => s.id === slotId);

    setSlots((prev) => prev.filter((s) => s.id !== slotId));
    deleteVisitSlotFirestore(slotId);

    if (slotToDelete) {
      const candidateId = slotToDelete.reservaCandidateId;
      const invitationId = slotToDelete.reservaInvitationId;

      // Find affected invitations
      const affectedInvs = invitaciones.filter(
        (inv) =>
          inv.reserva?.slotId === slotId ||
          (invitationId && inv.id === invitationId) ||
          (candidateId && inv.candidateId === candidateId)
      );

      const affectedCandIds = new Set<string>();
      if (candidateId) affectedCandIds.add(candidateId);

      affectedInvs.forEach((inv) => {
        if (inv.candidateId) affectedCandIds.add(inv.candidateId);

        const updatedInv: InvitacionVisita = {
          ...inv,
          status: 'ABIERTO',
          reserva: undefined,
        };
        saveInvitacionFirestore(updatedInv);
        setInvitaciones((prev) =>
          prev.map((i) => (i.id === updatedInv.id ? updatedInv : i))
        );
      });

      affectedCandIds.forEach((cId) => {
        setCandidatos((prev) =>
          prev.map((c) => {
            if (c.id === cId) {
              const updated = { ...c, estado: 'preseleccionado' as CandidateStatus };
              saveCandidatoFirestore(updated);
              return updated;
            }
            return c;
          })
        );
      });
    }
  };

  const handleDeleteSlotsBatch = (slotIds: string[]) => {
    if (!slotIds || slotIds.length === 0) return;
    const idsSet = new Set(slotIds);
    const targetSlots = slots.filter((s) => idsSet.has(s.id));

    setSlots((prev) => prev.filter((s) => !idsSet.has(s.id)));
    deleteMultipleSlotsFirestore(slotIds);

    const candidateIds = new Set<string>();
    const invitationIds = new Set<string>();

    targetSlots.forEach((s) => {
      if (s.reservaCandidateId) candidateIds.add(s.reservaCandidateId);
      if (s.reservaInvitationId) invitationIds.add(s.reservaInvitationId);
    });

    const affectedInvs = invitaciones.filter(
      (inv) =>
        (inv.reserva?.slotId && idsSet.has(inv.reserva.slotId)) ||
        invitationIds.has(inv.id) ||
        candidateIds.has(inv.candidateId)
    );

    affectedInvs.forEach((inv) => {
      if (inv.candidateId) candidateIds.add(inv.candidateId);

      const updatedInv: InvitacionVisita = {
        ...inv,
        status: 'ABIERTO',
        reserva: undefined,
      };
      saveInvitacionFirestore(updatedInv);
      setInvitaciones((prev) =>
        prev.map((i) => (i.id === updatedInv.id ? updatedInv : i))
      );
    });

    candidateIds.forEach((cId) => {
      setCandidatos((prev) =>
        prev.map((c) => {
          if (c.id === cId) {
            const updated = { ...c, estado: 'preseleccionado' as CandidateStatus };
            saveCandidatoFirestore(updated);
            return updated;
          }
          return c;
        })
      );
    });
  };

  const handleUpdateSlot = (updatedSlot: VisitSlot) => {
    const prevSlot = slots.find((s) => s.id === updatedSlot.id);

    setSlots((prev) =>
      prev.map((s) => (s.id === updatedSlot.id ? updatedSlot : s))
    );
    saveVisitSlotFirestore(updatedSlot);

    // If a previously reserved slot is now freed/unreserved
    if (prevSlot && (prevSlot.reservaCandidateId || prevSlot.reservaInvitationId)) {
      if (!updatedSlot.reservaCandidateId || updatedSlot.disponible) {
        const candidateId = prevSlot.reservaCandidateId;
        const invitationId = prevSlot.reservaInvitationId;

        const affectedInvs = invitaciones.filter(
          (inv) =>
            inv.reserva?.slotId === updatedSlot.id ||
            (invitationId && inv.id === invitationId) ||
            (candidateId && inv.candidateId === candidateId)
        );

        const affectedCandIds = new Set<string>();
        if (candidateId) affectedCandIds.add(candidateId);

        affectedInvs.forEach((inv) => {
          if (inv.candidateId) affectedCandIds.add(inv.candidateId);

          const updatedInv: InvitacionVisita = {
            ...inv,
            status: 'ABIERTO',
            reserva: undefined,
          };
          saveInvitacionFirestore(updatedInv);
          setInvitaciones((prev) =>
            prev.map((i) => (i.id === updatedInv.id ? updatedInv : i))
          );
        });

        affectedCandIds.forEach((cId) => {
          setCandidatos((prev) =>
            prev.map((c) => {
              if (c.id === cId) {
                const updated = { ...c, estado: 'preseleccionado' as CandidateStatus };
                saveCandidatoFirestore(updated);
                return updated;
              }
              return c;
            })
          );
        });
      }
    }
  };

  // Import data handler (for syncing from other app)
  const handleImportData = (importedData: { candidatos?: Candidato[]; inmuebles?: Inmueble[] }) => {
    if (importedData.inmuebles && Array.isArray(importedData.inmuebles)) {
      setInmuebles((prev) => {
        const existingIds = new Set(prev.map((i) => i.id));
        const newItems = importedData.inmuebles!.filter((i) => !existingIds.has(i.id));
        // UX-2 §6: importación masiva — se agrega el resultado de cada escritura para
        // poder avisar si alguna no se guardó (antes se descartaba cada promesa).
        const resultadosGuardado = newItems.map((inm) => saveInmuebleFirestore(inm));
        // UX-3: la importación también comunica su resultado real.
        void Promise.all(resultadosGuardado).then((resultados) =>
          ejecutarOperacion({
            accion: () => resultados.every(Boolean),
            mensajeExito: `Importación completada: ${newItems.length} inmueble(s).`,
            mensajeError: 'La importación no se ha podido completar por completo.',
            origenesDatos: ['inmuebles'],
          })
        );
        return [...newItems, ...prev];
      });
    }

    if (importedData.candidatos && Array.isArray(importedData.candidatos)) {
      setCandidatos((prev) => {
        const existingIds = new Set(prev.map((c) => c.id));
        const newItems = importedData.candidatos!.filter((c) => !existingIds.has(c.id));
        void Promise.all(newItems.map((cand) => saveCandidatoFirestore(cand))).then((resultados) =>
          ejecutarOperacion({
            accion: () => resultados.every(Boolean),
            mensajeExito: `Importación completada: ${newItems.length} candidato(s).`,
            mensajeError: 'La importación de candidatos no se ha podido completar.',
            origenesDatos: ['candidatos'],
          })
        );
        return [...newItems, ...prev];
      });
    }
  };

  // Handler to run AI analysis for questionnaire responses
  const handleRunAiAnalysisQuestionnaire = async (
    candidateId: string,
    customRespuestas?: RespuestaIncidencia[],
    customInfoAdicional?: string,
    customNombre?: string
  ) => {
    const candidate = candidatos.find((c) => c.id === candidateId);
    const respuestasToAnalyze = customRespuestas || candidate?.cuestionarioIncidencias?.respuestas;
    if (!respuestasToAnalyze || respuestasToAnalyze.length === 0) return;

    const candidatoNombre = customNombre || candidate?.nombre || 'Candidato';
    const informacionAdicional =
      customInfoAdicional !== undefined
        ? customInfoAdicional
        : candidate?.cuestionarioIncidencias?.informacionAdicional || '';

    try {
      const response = await fetch('/api/analizar-cuestionario', {
        method: 'POST',
        headers: await cabecerasIA(),
        body: JSON.stringify({
          candidatoNombre,
          respuestas: respuestasToAnalyze,
          informacionAdicional,
        }),
      });

      if (!response.ok) {
        throw new Error('Error en servidor al analizar cuestionario');
      }

      const analysisResult = await response.json();

      setCandidatos((prev) =>
        prev.map((c) => {
          if (c.id === candidateId) {
            const updated: Candidato = {
              ...c,
              cuestionarioIncidencias: {
                ...c.cuestionarioIncidencias!,
                completado: true,
                fechaCompletado: c.cuestionarioIncidencias?.fechaCompletado || new Date().toISOString(),
                numRespuestas: respuestasToAnalyze.length,
                totalPreguntas: 12,
                respuestas: respuestasToAnalyze,
                informacionAdicional,
                analisisIa: analysisResult,
              },
            };
            saveCandidatoFirestore(updated);
            return updated;
          }
          return c;
        })
      );

      if (selectedCandidateForModal && selectedCandidateForModal.id === candidateId) {
        setSelectedCandidateForModal((prev) =>
          prev
            ? {
                ...prev,
                cuestionarioIncidencias: {
                  ...prev.cuestionarioIncidencias!,
                  completado: true,
                  fechaCompletado: prev.cuestionarioIncidencias?.fechaCompletado || new Date().toISOString(),
                  numRespuestas: respuestasToAnalyze.length,
                  totalPreguntas: 12,
                  respuestas: respuestasToAnalyze,
                  informacionAdicional,
                  analisisIa: analysisResult,
                },
              }
            : null
        );
      }
    } catch (err) {
      console.error('Error al realizar el análisis del cuestionario:', err);
    }
  };

  // Handler for creating/submitting new Solicitud from Candidate Portal
  const handleSavePublicSolicitud = (newSol: SolicitudAlquiler) => {
    setSolicitudes((prev) => [newSol, ...prev]);
    saveSolicitudFirestore(newSol);

    // Also sync or create candidate record if not present
    const existingCandidate = candidatos.find(
      (c) => c.email.toLowerCase() === newSol.candidatoEmail.toLowerCase()
    );

    if (!existingCandidate) {
      const respuestas = newSol.cuestionarioData?.respuestas || [];
      const newCand: Candidato = {
        id: newSol.candidatoId,
        nombre: newSol.candidatoNombre,
        email: newSol.candidatoEmail,
        telefono: newSol.candidatoTelefono,
        estado: 'nuevo',
        fechaCreacion: new Date().toISOString().split('T')[0],
        inmuebleId: newSol.inmuebleId,
        inmuebleNombre: newSol.inmuebleNombre,
        tipoEmpleo: newSol.situacionLaboral,
        tipoContrato: newSol.tipoContrato,
        antiguedadLaboral: newSol.antiguedadLaboral,
        ingresosNetos: newSol.ingresosNetosMensuales,
        numPersonas: newSol.numTotalPersonas,
        otrosIngresos: newSol.otrosIngresos || 0,
        avalista: newSol.tieneAvalista,
        observaciones: '',
        documentos: newSol.documentos || [],
        scoreEstimado: newSol.scoreSolvencia || 82,
        cuestionarioToken: `q-${newSol.id}`,
        cuestionarioIncidencias: {
          completado: newSol.cuestionarioCompletado,
          fechaCompletado: newSol.cuestionarioCompletado ? new Date().toISOString() : undefined,
          numRespuestas: respuestas.length,
          totalPreguntas: 12,
          respuestas,
        },
      };
      saveCandidatoFirestore(newCand);
    }
  };

  // Handler for updating Solicitud Status / Notes
  const handleUpdateSolicitudState = (
    solicitudId: string,
    nuevoEstado: SolicitudEstado,
    notaPropietario?: string
  ) => {
    setSolicitudes((prev) =>
      prev.map((sol) => {
        if (sol.id === solicitudId) {
          const historialItem = {
            id: `h-${Date.now()}`,
            fecha: new Date().toISOString(),
            accion: `Cambio de estado a ${nuevoEstado}`,
            comentario: notaPropietario || `Estado cambiado a ${nuevoEstado}`,
            estadoAnterior: sol.estado,
            estadoNuevo: nuevoEstado,
          };

          const updated: SolicitudAlquiler = {
            ...sol,
            estado: nuevoEstado,
            notasPropietario: notaPropietario !== undefined ? notaPropietario : sol.notasPropietario,
            observacionesOwner: notaPropietario !== undefined ? notaPropietario : sol.observacionesOwner,
            historial: [historialItem, ...(sol.historial || [])],
            fechaActualizacion: new Date().toISOString(),
          };

          saveSolicitudFirestore(updated);
          if (selectedSolicitudForModal && selectedSolicitudForModal.id === solicitudId) {
            setSelectedSolicitudForModal(updated);
          }

          return updated;
        }
        return sol;
      })
    );
  };

  // Trigger AI analysis on a Solicitud
  const handleAiAnalysisSolicitud = async (sol: SolicitudAlquiler) => {
    try {
      const respuestasToAnalyze = sol.cuestionarioData?.respuestas || [];
      const response = await fetch('/api/analizar-cuestionario', {
        method: 'POST',
        headers: await cabecerasIA(),
        body: JSON.stringify({
          candidatoNombre: sol.candidatoNombre,
          respuestas: respuestasToAnalyze,
          informacionAdicional: '',
        }),
      });

      if (!response.ok) throw new Error('Error al analizar solicitud con IA');
      const analysisResult = await response.json();

      setSolicitudes((prev) =>
        prev.map((s) => {
          if (s.id === sol.id) {
            const updated = {
              ...s,
              estado: 'EN ANÁLISIS' as SolicitudEstado,
              analisisIa: analysisResult,
            };
            saveSolicitudFirestore(updated);
            if (selectedSolicitudForModal && selectedSolicitudForModal.id === sol.id) {
              setSelectedSolicitudForModal(updated);
            }
            return updated;
          }
          return s;
        })
      );
    } catch (err) {
      console.error('Error analizando solicitud con IA:', err);
    }
  };

  // Helper to synchronize documents from SolicitudDocumentacion into the candidate profile
  const syncCandidateWithSolicitudDoc = (
    solDoc: SolicitudDocumentacion,
    candidateList: Candidato[]
  ): { updatedCandidates: Candidato[]; targetCand: Candidato | null } => {
    const targetCand = candidateList.find(
      (c) =>
        c.id === solDoc.candidatoId ||
        (solDoc.candidatoNombre && c.nombre && c.nombre.trim().toLowerCase() === solDoc.candidatoNombre.trim().toLowerCase()) ||
        (solDoc.candidatoTelefono && c.telefono.replace(/\s+/g, '') === solDoc.candidatoTelefono.replace(/\s+/g, '')) ||
        (solDoc.candidatoEmail && c.email.toLowerCase() === solDoc.candidatoEmail.toLowerCase())
    );

    if (!targetCand) {
      return { updatedCandidates: candidateList, targetCand: null };
    }

    const existingDocs: DocumentoAnalizado[] = targetCand.documentosAnalizados || [];
    const mergedDocsMap = new Map<string, DocumentoAnalizado>();

    // 1. Add existing analyzed documents
    existingDocs.forEach((d) => {
      mergedDocsMap.set(d.id, d);
      if (d.nombreArchivo) {
        mergedDocsMap.set(`name_${d.nombreArchivo}`, d);
      }
    });

    // 2. Extract and merge uploaded files from SolicitudDocumentacion
    solDoc.documentos.forEach((item) => {
      (item.archivos || []).forEach((archivo) => {
        const existingById = mergedDocsMap.get(archivo.id);
        const existingByName = archivo.nombreArchivo ? mergedDocsMap.get(`name_${archivo.nombreArchivo}`) : undefined;
        const matched = existingById || existingByName;

        if (matched) {
          const updatedDoc: DocumentoAnalizado = {
            ...matched,
            tipoDocumento: item.tipo || matched.tipoDocumento,
            base64Data: archivo.base64Data || matched.base64Data,
            url: archivo.url || (matched as any).url,
            nombreArchivo: archivo.nombreArchivo || matched.nombreArchivo,
            estadoAnalisis: item.estado === 'validado' ? 'analizado' : matched.estadoAnalisis || 'pendiente',
          };
          mergedDocsMap.set(matched.id, updatedDoc);
        } else {
          const newDoc: DocumentoAnalizado = {
            id: archivo.id,
            candidatoId: targetCand.id,
            nombreArchivo: archivo.nombreArchivo,
            mimeType: archivo.mimeType || 'application/pdf',
            base64Data: archivo.base64Data,
            url: archivo.url,
            tipoDocumento: item.tipo || 'otro',
            fechaSubida: archivo.fechaSubida || new Date().toISOString().split('T')[0],
            estadoAnalisis: item.estado === 'validado' ? 'analizado' : 'pendiente',
          };
          mergedDocsMap.set(newDoc.id, newDoc);
        }
      });
    });

    const finalDocsAnalizados = Array.from(mergedDocsMap.values()).filter(
      (doc, index, self) => self.findIndex((d) => d.id === doc.id) === index
    );

    const updatedDocumentosList = (targetCand.documentos || []).map((docStatus) => {
      const isUploaded = solDoc.documentos.some((d) => {
        const hasFiles = d.archivos && d.archivos.length > 0;
        if (!hasFiles) return false;
        const normItemName = d.nombre.toLowerCase();
        const normStatusName = docStatus.nombre.toLowerCase();
        return (
          normItemName.includes(normStatusName) ||
          normStatusName.includes(normItemName) ||
          (d.tipo === 'nomina' && normStatusName.includes('nómina')) ||
          (d.tipo === 'dni_nie' && (normStatusName.includes('dni') || normStatusName.includes('nie'))) ||
          (d.tipo === 'contrato' && normStatusName.includes('contrato')) ||
          (d.tipo === 'vida_laboral' && normStatusName.includes('laboral')) ||
          (d.tipo === 'renta' && normStatusName.includes('renta'))
        );
      });

      return {
        ...docStatus,
        subido: isUploaded || docStatus.subido,
      };
    });

    const isComplete =
      solDoc.estado === 'COMPLETADA' ||
      solDoc.estado === 'APROBADA' ||
      solDoc.documentos.every((d) => !d.obligatorio || (d.archivos && d.archivos.length > 0));

    const isPartial =
      solDoc.estado === 'PARCIALMENTE_APORTADA' ||
      solDoc.documentos.some((d) => d.archivos && d.archivos.length > 0);

    const estadoDoc = isComplete ? 'completa' : isPartial ? 'parcial' : targetCand.estadoDocumentacion || 'solicitada';

    const updatedCand: Candidato = {
      ...targetCand,
      documentosAnalizados: finalDocsAnalizados,
      documentos: updatedDocumentosList,
      estadoDocumentacion: estadoDoc,
    };

    const updatedCandidates = candidateList.map((c) => (c.id === updatedCand.id ? updatedCand : c));
    return { updatedCandidates, targetCand: updatedCand };
  };

  // Handlers for Solicitudes de Documentación (Fase 2)
  const handleSaveSolicitudDoc = async (solDoc: SolicitudDocumentacion) => {
    const propietarioId = resolverPropietarioIdDeInmueble(solDoc.inmuebleId, solDoc.propietarioId);
    const solConAmbito: SolicitudDocumentacion = propietarioId ? { ...solDoc, propietarioId } : solDoc;
    setSolicitudesDoc((prev) => {
      const exists = prev.some((s) => s.id === solConAmbito.id);
      if (exists) {
        return prev.map((s) => (s.id === solConAmbito.id ? solConAmbito : s));
      }
      return [solConAmbito, ...prev];
    });
    await saveSolicitudDocFirestore(solConAmbito);

    // Synchronize uploaded documents immediately to candidate profile
    setCandidatos((currentCandidatos) => {
      const { updatedCandidates, targetCand } = syncCandidateWithSolicitudDoc(solDoc, currentCandidatos);
      if (targetCand) {
        saveCandidatoFirestore(targetCand);
        if (selectedCandidateForModal && selectedCandidateForModal.id === targetCand.id) {
          setSelectedCandidateForModal(targetCand);
        }
      }
      return updatedCandidates;
    });
  };

  const handlePublicDocSubmit = async (
    targetToken: string,
    updatedDocs: ItemDocumentoSolicitado[],
    isFinalSubmit: boolean
  ) => {
    const existing = solicitudesDoc.find(
      (s) =>
        s.token === targetToken ||
        s.id === targetToken ||
        s.id === `doc-${targetToken}` ||
        s.token === activePublicDocToken ||
        s.id === activePublicDocToken ||
        (activePublicDocToken && (s.token.includes(activePublicDocToken) || activePublicDocToken.includes(s.token)))
    );
    if (!existing) return;

    const allUploaded = updatedDocs.every(
      (d) => (d.archivos && d.archivos.length > 0) || !d.obligatorio
    );

    const newEstado = isFinalSubmit
      ? allUploaded
        ? 'COMPLETADA'
        : 'PARCIALMENTE_APORTADA'
      : existing.estado === 'PENDIENTE' || existing.estado === 'SOLICITADA'
      ? 'PARCIALMENTE_APORTADA'
      : existing.estado;

    const newHistorial = [
      ...existing.historial,
      {
        id: `h-${Date.now()}`,
        fecha: new Date().toLocaleString('es-ES'),
        autor: 'candidato' as const,
        accion: isFinalSubmit ? 'Documentación enviada' : 'Documentos actualizados',
        detalle: isFinalSubmit
          ? 'El candidato finalizó y envió la documentación para su revisión'
          : 'El candidato aportó o modificó archivos adjuntos',
      },
    ];

    const updated: SolicitudDocumentacion = {
      ...existing,
      documentos: updatedDocs,
      estado: newEstado,
      fechaUltimaActividad: new Date().toISOString(),
      historial: newHistorial,
    };

    await handleSaveSolicitudDoc(updated);
  };

  // Handlers for Formalización & Contratos LAU (Fase 3)
  const handleOpenFormalizarModal = (
    candidato: Candidato,
    inmueble?: Inmueble,
    contrato?: ContratoFormalizacion
  ) => {
    const targetInm = inmueble || inmuebles.find((i) => i.id === candidato.inmuebleId);
    const existing = contrato || contratos.find((c) => c.candidatoId === candidato.id);
    setFormalizarModalState({
      isOpen: true,
      candidato,
      inmueble: targetInm,
      contrato: existing,
    });
  };

  const handleSaveContrato = async (
    savedContrato: ContratoFormalizacion,
    marcarInmuebleAlquilado?: boolean
  ) => {
    // El PID contractual se deriva primero de la ficha patrimonial vinculada;
    // solo se usa el PID de sesión como respaldo para inmuebles legacy sin
    // titular explícito. Así un gestor nunca reetiqueta el inmueble delegado.
    let contratoAsegurado = savedContrato;
    if (!savedContrato.propietarioId) {
      const inmuebleVinculado = scopedInmuebles.find((i) => i.id === savedContrato.inmuebleId);
      const propietarioInmueble = inmuebleVinculado?.propietarioId || inmuebleVinculado?.propietarioPrincipalId;
      const propietarioRespaldo = currentUser?.tipoPerfil === 'PROPIETARIO' ? currentUser.propietarioId : undefined;
      const propietarioId = propietarioInmueble || propietarioRespaldo;
      if (propietarioId) contratoAsegurado = { ...savedContrato, propietarioId };
    }

    // Garantiza que el contrato nazca ya con su calendario de cobros materializado,
    // conservando cualquier periodo ya existente (pagos/justificantes no se tocan).
    const contratoConCobros: ContratoFormalizacion =
      contratoAsegurado.registroCobros && contratoAsegurado.registroCobros.length > 0
        ? contratoAsegurado
        : { ...contratoAsegurado, registroCobros: generarPeriodosParaContrato(contratoAsegurado) };

    let inmueblePersistido: Inmueble | undefined;
    let contratoPersistido = contratoConCobros;
    if (marcarInmuebleAlquilado) {
      const resultado = await persistirTransicionAlquilerFirestore(contratoConCobros, { marcarInmuebleAlquilado: true });
      contratoPersistido = resultado.contrato;
      inmueblePersistido = resultado.inmueble;
    } else {
      await saveContratoFirestore(contratoConCobros);
    }

    setContratos((prev) => {
      const exists = prev.some((c) => c.id === contratoPersistido.id);
      return exists
        ? prev.map((c) => (c.id === contratoPersistido.id ? contratoPersistido : c))
        : [contratoPersistido, ...prev];
    });
    if (inmueblePersistido) {
      setInmuebles((prev) => prev.map((i) => i.id === inmueblePersistido!.id ? inmueblePersistido! : i));
    }
  };

  const handleFinalizarContrato = async (contratoId: string) => {
    const targetContrato = contratos.find((c) => c.id === contratoId);
    if (!targetContrato) return;

    const fechaFin = new Date().toISOString().split('T')[0];
    const updatedContrato: ContratoFormalizacion = targetContrato.estado === 'FINALIZADO'
      ? targetContrato
      : {
      ...targetContrato,
      estado: 'FINALIZADO',
      esVigente: false,
      fechaFinContrato: targetContrato.fechaFinContrato || fechaFin,
      fechaActualizacion: new Date().toISOString(),
      historial: [
        {
          id: `hist-${Date.now()}`,
          fecha: new Date().toLocaleString('es-ES'),
          autor: 'sistema',
          accion: 'Contrato finalizado',
          detalle: 'El contrato concluyó su vigencia y pasa a formar parte del historial del inmueble.',
        },
        ...targetContrato.historial,
      ],
    };

    const resultado = await persistirTransicionAlquilerFirestore(updatedContrato, { liberarInmueble: true });
    setContratos((prev) => prev.map((c) => (c.id === contratoId ? resultado.contrato : c)));
    if (resultado.inmueble) {
      setInmuebles((prev) => prev.map((i) => i.id === resultado.inmueble!.id ? resultado.inmueble! : i));
    }
  };

  const handlePersistirCicloContrato = async (contrato: ContratoFormalizacion, habitacion?: HabitacionInmueble) => {
    const resultado = await persistirTransicionAlquilerFirestore(contrato, {
      liberarInmueble: true,
      ...(habitacion ? { habitacion } : {}),
    });
    setContratos((prev) => prev.map((c) => c.id === contrato.id ? resultado.contrato : c));
    if (resultado.inmueble) {
      setInmuebles((prev) => prev.map((i) => i.id === resultado.inmueble!.id ? resultado.inmueble! : i));
    }
  };

  const handleDeleteContrato = async (contratoId: string) => {
    setContratos((prev) => prev.filter((c) => c.id !== contratoId));
    await deleteContratoFirestore(contratoId);
  };

  // BLOQUE B — Handlers de Tesorería (aditivos; no alteran otros flujos)
  const handleSaveTesoreriaLiquidacion = async (liq: LiquidacionPropietario) => {
    setTesoreriaLiquidaciones((prev) => {
      const exists = prev.some((l) => l.id === liq.id);
      return exists ? prev.map((l) => (l.id === liq.id ? liq : l)) : [liq, ...prev];
    });
    await saveLiquidacionFirestore(liq);
  };

  const handleSaveTesoreriaGasto = async (gasto: GastoInmueble) => {
    setTesoreriaGastos((prev) => {
      const exists = prev.some((g) => g.id === gasto.id);
      return exists ? prev.map((g) => (g.id === gasto.id ? gasto : g)) : [gasto, ...prev];
    });
    await saveGastoTesoreriaFirestore(gasto);
  };

  const handleDeleteTesoreriaGasto = async (gastoId: string) => {
    setTesoreriaGastos((prev) => prev.filter((g) => g.id !== gastoId));
    await deleteGastoTesoreriaFirestore(gastoId);
  };

  const handleSaveTesoreriaOrdenPago = async (orden: OrdenPago) => {
    setTesoreriaOrdenesPago((prev) => {
      const exists = prev.some((o) => o.id === orden.id);
      return exists ? prev.map((o) => (o.id === orden.id ? orden : o)) : [orden, ...prev];
    });
    await saveOrdenPagoFirestore(orden);
  };

  const handleSaveTesoreriaFicheroSepa = async (fichero: FicheroSEPA) => {
    setTesoreriaFicherosSepa((prev) => {
      const exists = prev.some((f) => f.id === fichero.id);
      return exists ? prev.map((f) => (f.id === fichero.id ? fichero : f)) : [fichero, ...prev];
    });
    await saveFicheroSepaFirestore(fichero);
  };

  const handleSaveTesoreriaMandatoSepa = async (mandato: MandatoSEPA) => {
    setTesoreriaMandatosSepa((prev) => {
      const exists = prev.some((m) => m.id === mandato.id);
      return exists ? prev.map((m) => (m.id === mandato.id ? mandato : m)) : [mandato, ...prev];
    });
    await saveMandatoSepaFirestore(mandato);
  };

  const handleSaveContratosBatch = async (lista: ContratoFormalizacion[]) => {
    setContratos(lista);
    for (const c of lista) {
      await saveContratoFirestore(c);
    }
  };

  // FASE 2.0 — Handlers de gastos. Se garantiza SIEMPRE propietarioId (clave de
  // aislamiento), resolviéndolo desde el inmueble o el propietario autenticado.
  // Devuelve el documento final (lo necesita la subida de factura del modal).
  const resolvePropietarioId = (inmuebleId: string, previo?: string): string => {
    if (previo) return previo;
    const inm = inmuebles.find((i) => i.id === inmuebleId);
    return (
      inm?.propietarioId ||
      inm?.propietarioPrincipalId ||
      (currentUser?.tipoPerfil === 'PROPIETARIO' ? currentUser.propietarioId || '' : '') ||
      ''
    );
  };

  const handleSaveGasto = async (gasto: Gasto): Promise<Gasto> => {
    const finalGasto: Gasto = {
      ...gasto,
      propietarioId: resolvePropietarioId(gasto.inmuebleId, gasto.propietarioId),
    };

    setGastos((prev) => {
      const exists = prev.some((g) => g.id === finalGasto.id);
      return exists
        ? prev.map((g) => (g.id === finalGasto.id ? finalGasto : g))
        : [finalGasto, ...prev];
    });
    await saveGastoFirestore(finalGasto);
    return finalGasto;
  };

  const handleDeleteGasto = async (gastoId: string) => {
    setGastos((prev) => prev.filter((g) => g.id !== gastoId));
    await deleteGastoFirestore(gastoId);
  };

  // FASE 2.2 — Plantillas de gastos recurrentes.
  const handleSaveRecurrente = async (plantilla: GastoRecurrente): Promise<void> => {
    const finalPlantilla: GastoRecurrente = {
      ...plantilla,
      propietarioId: resolvePropietarioId(plantilla.inmuebleId, plantilla.propietarioId),
    };
    setGastosRecurrentes((prev) => {
      const exists = prev.some((r) => r.id === finalPlantilla.id);
      return exists
        ? prev.map((r) => (r.id === finalPlantilla.id ? finalPlantilla : r))
        : [finalPlantilla, ...prev];
    });
    await saveGastoRecurrenteFirestore(finalPlantilla);
  };

  const handleDeleteRecurrente = async (plantillaId: string) => {
    // Los apuntes ya materializados se conservan (histórico).
    setGastosRecurrentes((prev) => prev.filter((r) => r.id !== plantillaId));
    await deleteGastoRecurrenteFirestore(plantillaId);
  };

  // FASE 2.3 — Préstamos. Al guardar se crea/actualiza la plantilla recurrente
  // de la cuota (importe = cuota constante francesa); al eliminar se desactiva
  // esa plantilla, conservando los recibos ya generados.
  const handleSavePrestamo = async (prestamo: Prestamo): Promise<void> => {
    const propietarioId = resolvePropietarioId(prestamo.inmuebleId, prestamo.propietarioId);
    const inm = inmuebles.find((i) => i.id === prestamo.inmuebleId);

    // FASE 2.4: con carencia/tipo variable, la primera cuota debida y el mes de
    // inicio de la plantilla se derivan del cuadro; en el caso simple coinciden
    // con la cuota constante francesa y el mes de inicio del préstamo.
    const tabla = generarTablaAmortizacion(prestamo);
    const primeraConCuota = tabla.find((f) => f.cuota > 0);
    const cuotaNominal =
      primeraConCuota?.cuota ||
      calcularCuotaConstante(prestamo.capitalInicial, prestamo.tasaInteresAnual, prestamo.plazoMeses);
    const inicioPlantilla = primeraConCuota?.periodo || prestamo.fechaInicio;

    const concepto = `Cuota ${prestamo.tipo === 'HIPOTECARIO' ? 'hipotecaria' : 'de préstamo'}${
      inm ? ` · ${inm.direccion}` : ''
    }`;

    const recurrenteId = prestamo.gastoRecurrenteId;
    const existente = recurrenteId
      ? gastosRecurrentes.find((r) => r.id === recurrenteId)
      : undefined;

    const base = crearGastoRecurrente({
      inmuebleId: prestamo.inmuebleId,
      propietarioId,
      categoria: 'CUOTA_HIPOTECARIA',
      concepto,
      importe: cuotaNominal,
      frecuencia: 'MENSUAL',
      diaVencimiento: prestamo.diaVencimiento,
      fechaInicio: inicioPlantilla,
      creadoPor: currentUser?.nombre,
      creadoPorId: currentUser?.id,
    });
    const plantilla: GastoRecurrente = normalizarRecurrente({
      ...base,
      ...(recurrenteId ? { id: recurrenteId } : {}),
      proveedor: prestamo.entidad?.trim() || undefined,
      concepto,
      importe: cuotaNominal,
      aCargoDe: 'arrendador',
      deducible: false,
      metodoPago: 'domiciliacion',
      notas: prestamo.descripcion?.trim() || undefined,
      activo: prestamo.activo,
      ...(existente
        ? { ultimoPeriodoGenerado: existente.ultimoPeriodoGenerado, createdAt: existente.createdAt }
        : {}),
    });
    await handleSaveRecurrente(plantilla);

    const finalPrestamo: Prestamo = {
      ...prestamo,
      propietarioId,
      gastoRecurrenteId: plantilla.id,
      updatedAt: new Date().toISOString(),
    };
    setPrestamos((prev) => {
      const exists = prev.some((p) => p.id === finalPrestamo.id);
      return exists
        ? prev.map((p) => (p.id === finalPrestamo.id ? finalPrestamo : p))
        : [finalPrestamo, ...prev];
    });
    await savePrestamoFirestore(finalPrestamo);
  };

  const handleDeletePrestamo = async (prestamoId: string) => {
    const prestamo = prestamos.find((p) => p.id === prestamoId);
    if (prestamo?.gastoRecurrenteId) {
      const plantilla = gastosRecurrentes.find((r) => r.id === prestamo.gastoRecurrenteId);
      // Se desactiva la plantilla vinculada; los recibos históricos se conservan.
      if (plantilla && plantilla.activo) {
        await handleSaveRecurrente({
          ...plantilla,
          activo: false,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    setPrestamos((prev) => prev.filter((p) => p.id !== prestamoId));
    await deletePrestamoFirestore(prestamoId);
  };

  // FASE 3.1 — Expedientes de recomercialización.
  const handleSaveExpedienteRecomerc = async (expediente: ExpedienteRecomercializacion) => {
    const propietarioId = resolvePropietarioId(expediente.inmuebleId, expediente.propietarioId);
    const finalExp: ExpedienteRecomercializacion = { ...expediente, propietarioId };
    await saveExpedienteRecomercializacionFirestore(finalExp);
    setExpedientesRecomerc((prev) => {
      const exists = prev.some((e) => e.id === finalExp.id);
      return exists
        ? prev.map((e) => (e.id === finalExp.id ? finalExp : e))
        : [finalExp, ...prev];
    });
  };
  const handleDeleteExpedienteRecomerc = async (id: string) => {
    // FASE 3.2: limpia también las fotos de inspección de Storage (best-effort).
    const expediente = expedientesRecomerc.find((e) => e.id === id);
    const fotos = expediente?.revisionFotografica?.fotografias ?? [];
    await Promise.all(fotos.map((f) => deleteFotoInspeccionStorage(f.storagePath)));
    setExpedientesRecomerc((prev) => prev.filter((e) => e.id !== id));
    await deleteExpedienteRecomercializacionFirestore(id);
  };
  // Puntos de entrada desde la ficha del inmueble / el contrato.
  const handleRecomercializarInmueble = (inmuebleId: string, contratoAnteriorId?: string) => {
    setNuevoExpedienteCtx({ inmuebleId, contratoAnteriorId });
    setActiveSection('recomercializacion');
  };

  // FASE 3.6 — directorio de inmobiliarias, propuestas (RFP) y leads.
  const handleSaveInmobiliaria = async (agencia: InmobiliariaDirectorio) => {
    setInmobiliariasDirectorio((prev) => {
      const exists = prev.some((a) => a.id === agencia.id);
      return exists ? prev.map((a) => (a.id === agencia.id ? agencia : a)) : [agencia, ...prev];
    });
    await saveInmobiliariaFirestore(agencia);
  };
  const handleDeleteInmobiliaria = async (id: string) => {
    setInmobiliariasDirectorio((prev) => prev.filter((a) => a.id !== id));
    await deleteInmobiliariaFirestore(id);
  };
  const handleSavePropuestaInmobiliaria = async (propuesta: PropuestaInmobiliaria) => {
    setPropuestasInmobiliaria((prev) => {
      const exists = prev.some((p) => p.id === propuesta.id);
      return exists ? prev.map((p) => (p.id === propuesta.id ? propuesta : p)) : [propuesta, ...prev];
    });
    await savePropuestaInmobiliariaFirestore(propuesta);
  };
  const handleSaveLeadInmobiliario = async (lead: LeadInmobiliario) => {
    setLeadsInmobiliarios((prev) => {
      const exists = prev.some((l) => l.id === lead.id);
      return exists ? prev.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...prev];
    });
    await saveLeadInmobiliarioFirestore(lead);
  };

  // FASE 3.6 — cierre del ciclo: garantiza que el contrato anterior queda
  // FINALIZADO y el inmueble liberado (disponible) para un nuevo anuncio o
  // contrato, SIEMPRE sobre la misma ficha (mismo inmuebleId).
  const handleCerrarExpedienteRecomerc = async (
    expediente: ExpedienteRecomercializacion,
    _resultado: 'REARRENDADO' | 'VENDIDO'
  ) => {
    const contratoVinculado =
      (expediente.contratoAnteriorId && contratos.find((c) => c.id === expediente.contratoAnteriorId)) ||
      contratos
        .filter((c) => c.inmuebleId === expediente.inmuebleId && c.estado !== 'FINALIZADO')
        .sort((a, b) => (b.fechaInicioContrato || '').localeCompare(a.fechaInicioContrato || ''))[0];

    if (contratoVinculado) {
      // Reutiliza el flujo oficial incluso si el contrato ya aparece finalizado:
      // el reintento idempotente puede reparar referencias patrimoniales antiguas.
      await handleFinalizarContrato(contratoVinculado.id);
    } else {
      const inm = inmuebles.find((i) => i.id === expediente.inmuebleId);
      if (inm && (inm.estado !== 'disponible' || inm.contratoActivoId || inm.inquilinoActualId)) {
        const libre: Inmueble = {
          ...inm,
          estado: 'disponible',
          inquilinoActualId: undefined,
          inquilinoActualNombre: undefined,
          contratoActivoId: undefined,
        };
        const guardado = await saveInmuebleFirestore(libre);
        if (!guardado) throw new Error('No se pudo liberar el inmueble; el expediente de recomercialización permanece abierto.');
        setInmuebles((prev) => prev.map((i) => (i.id === libre.id ? libre : i)));
      }
    }
    // El expediente solo se marca cerrado tras confirmar el ciclo contractual
    // y la liberación patrimonial que correspondan.
    await handleSaveExpedienteRecomerc(expediente);
  };

  // Handlers for Propietarios y Cuentas Bancarias
  const handleSavePropietario = async (propietario: Propietario) => {
    await savePropietarioFirestore(propietario); // mutación + audit_logs en un solo commit
    setPropietarios((prev) => {
      const exists = prev.some((p) => p.id === propietario.id);
      return exists
        ? prev.map((p) => (p.id === propietario.id ? propietario : p))
        : [propietario, ...prev];
    });
  };

  const handleDeletePropietario = async (_propietarioId: string) => {
    // No se borra una identidad jurídica con titularidades/histórico: Rules
    // impiden el borrado directo. Requiere el flujo de baja no destructiva.
    throw new Error('No se puede eliminar una ficha jurídica con historial.');
  };

  // PROPIETARIOS / TITULARES: UNA sola pantalla (`PropietariosSection`) para el ADMINISTRADOR
  // (`propietarios`) y para el PROPIETARIO (`titulares`). Qué ofrece lo decide el espejo de las
  // Rules (`permisosTitulares`): el master crea y edita todas las fichas; el PROPIETARIO crea y
  // mantiene TANTAS fichas de titular como necesite dentro de su ámbito (sin tope) y la suya;
  // cualquier otro perfil queda en consulta. Nunca se ofrece una acción que Firestore vaya a denegar.
  const renderPropietariosTitulares = () => {
    if (!currentUser) return null;
    const permisos = permisosTitulares(currentUser, titularesVisibles, ADMIN_MASTER_EMAIL);
    return (
      <PropietariosSection
        propietarios={titularesVisibles}
        inmuebles={inmueblesCarteraOperativa}
        puedeGestionar={permisos.puedeGestionar}
        puedeCrear={permisos.puedeCrear}
        puedeCrearFichaPropia={permisos.puedeCrearFichaPropia}
        ambitoPropietarioId={permisos.ambitoPropietarioId}
        fichasEditablesIds={permisos.fichasEditablesIds}
        idFichaPropia={permisos.idFichaPropia}
        onSavePropietario={handleSavePropietario}
        onDeletePropietario={handleDeletePropietario}
        onSelectInmueble={() => setActiveSection('inmuebles')}
        onCrearInmueble={(propietarioId) => {
          setAltaInmuebleDesdePropietarioId(propietarioId);
          setActiveSection('inmuebles');
        }}
      />
    );
  };

  // Handlers for Seguro de Impago
  const handleOpenCrearSeguroModal = (candidato?: Candidato, inmueble?: Inmueble) => {
    setCandidateForCrearSeguro(candidato || null);
    setInmuebleForCrearSeguro(inmueble || null);
    setShowCrearSeguroModal(true);
  };

  const handleSaveSolicitudSeguro = async (sol: SolicitudSeguroImpago) => {
    setSolicitudesSeguro((prev) => {
      const idx = prev.findIndex((s) => s.id === sol.id);
      if (idx >= 0) {
        return prev.map((s) => (s.id === sol.id ? sol : s));
      }
      return [sol, ...prev];
    });
    await saveSolicitudSeguroFirestore(sol);
  };

  const handleDeleteSolicitudSeguro = async (solId: string) => {
    setSolicitudesSeguro((prev) => prev.filter((s) => s.id !== solId));
    await deleteSolicitudSeguroFirestore(solId);
  };

  const handleSaveAseguradora = async (aseg: ConfiguracionAseguradora) => {
    setAseguradoras((prev) => {
      const idx = prev.findIndex((a) => a.id === aseg.id);
      if (idx >= 0) {
        return prev.map((a) => (a.id === aseg.id ? aseg : a));
      }
      return [...prev, aseg];
    });
    await saveAseguradoraFirestore(aseg);
  };

  const handleSaveAllAseguradoras = async (newList: ConfiguracionAseguradora[]) => {
    setAseguradoras(newList);
    for (const aseg of newList) {
      await saveAseguradoraFirestore(aseg);
    }
  };

  const handleDeleteAseguradora = async (asegId: string) => {
    setAseguradoras((prev) => prev.filter((a) => a.id !== asegId));
    await deleteAseguradoraFirestore(asegId);
  };

  const handleSaveGmailConfig = async (newConfig: GmailIntegracionConfig) => {
    setGmailConfig(newConfig);
    await saveGmailConfigFirestore(newConfig);
  };

  // --- AUDIT LOG HELPER ---
  const logAudit = async (accion: string, modulo: string, detalle: string, entidadId?: string, persistir = true) => {
    const log: AuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      fechaHora: new Date().toISOString(),
      usuarioId: currentUser?.id || 'admin_root',
      usuarioEmail: currentUser?.email || 'admin@rentselect.es',
      usuarioNombre: currentUser?.nombre || 'Administrador',
      accion,
      descripcion: detalle,
      entidadAfectada: (modulo === 'USUARIOS'
        ? 'usuario'
        : modulo === 'PROFESIONALES'
        ? 'profesional'
        : modulo === 'INMUEBLES'
        ? 'inmueble'
        : modulo === 'INVITACIONES'
        ? 'enlace'
        : modulo === 'ESPECIALIDADES'
        ? 'especialidad'
        : 'modulo') as any,
      idAfectado: entidadId || 'sistema',
      resultado: 'EXITO',
      detalles: { modulo },
    };
    setAuditLogs((prev) => [log, ...prev]);
    // Las escrituras de identidad ya incluyen el evento canónico en su commit.
    // Aquí solo se conserva el mensaje de UI, sin duplicar audit_logs.
    if (persistir) await saveAuditLogFirestore(log);
  };

  // --- HANDLERS FOR USERS & RBAC ---
  const handleSaveUsuario = async (user: UsuarioApp) => {
    const previo = usuarios.find((u) => u.id === user.id);
    await saveUsuarioFirestore(user, previo ? 'MODIFICAR_USUARIO' : 'GUARDAR_USUARIO'); // cuenta/espejo y evento en commit único
    setUsuarios((prev) => {
      const idx = prev.findIndex((u) => u.id === user.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = user;
        return next;
      }
      return [user, ...prev];
    });
    // Alta: mensaje clásico. Edición: acción MODIFICAR_USUARIO con diff de
    // campos (sin secretos) para trazabilidad de la administración.
    await logAudit(
      previo ? 'MODIFICAR_USUARIO' : 'GUARDAR_USUARIO',
      'USUARIOS',
      previo
        ? `Usuario ${user.nombre} (${user.email}) modificado: ${resumenCambiosUsuario(previo, user)}`
        : `Usuario ${user.nombre} (${user.email}) guardado con perfil ${user.tipoPerfil}`,
      user.id,
      false // evento canónico ya persistido con la ficha y su espejo
    );
  };

  const handleDeleteUsuario = async (userId: string) => {
    const u = usuarios.find((x) => x.id === userId);
    if (!u) throw new Error('Usuario inexistente');
    if (u.email.toLowerCase() === 'sarqsan2@gmail.com') throw new Error('No se puede desactivar el master');
    // Baja reversible, conserva identidad e histórico y revoca el espejo
    // dentro de la MISMA transacción auditada. Nunca delete sin rastro.
    const deBaja = { ...u, estado:'INACTIVO' as const, updatedAt:new Date().toISOString() };
    await saveUsuarioFirestore(deBaja, 'BAJA_USUARIO');
    setUsuarios(prev => prev.map(x => x.id === userId ? deBaja : x));
  };

  // --- BAJA SEGURA DE ACCESO (Bloque Borrado Seguro; sin borrado patrimonial) ---
  // Retira el acceso pasando a INACTIVO (reversible vía editor), conserva
  // fichas/contratos/documentos/históricos/auditoría y sincroniza el espejo de
  // identidad para revocar el rol en las reglas. Nunca borra documentos: no
  // usa deleteDoc ni toca Auth (sin vía administrativa desde frontend).
  const handleBajaUsuario = async (userId: string, motivo?: string) => {
    const objetivo = usuarios.find((x) => x.id === userId);
    if (!objetivo) throw new Error('Usuario no encontrado.');
    const rechazo = validarBajaUsuario({
      operador: currentUser ? { id: currentUser.id, email: currentUser.email } : null,
      objetivo,
    });
    if (rechazo) throw new Error(rechazo);
    const estadoAnterior = objetivo.estado;
    const deBaja = aplicarBajaUsuario(objetivo);
    await saveUsuarioFirestore(deBaja, 'BAJA_USUARIO'); // baja, espejo y audit_logs atómicos
    setUsuarios((prev) => prev.map((x) => (x.id === userId ? deBaja : x)));
    await logAudit(
      'BAJA_USUARIO',
      'USUARIOS',
      detalleBajaUsuario(objetivo, motivo, estadoAnterior),
      userId,
      false // evento canónico incluido en la transacción de baja
    );
  };

  // --- HANDLERS FOR PROFESIONALES ---
  const handleSaveProfesional = async (prof: Profesional) => {
    setProfesionales((prev) => {
      const idx = prev.findIndex((p) => p.id === prof.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = prof;
        return next;
      }
      return [prof, ...prev];
    });
    await saveProfesionalFirestore(prof);
    await logAudit(
      'GUARDAR_PROFESIONAL',
      'PROFESIONALES',
      `Profesional ${prof.nombreComercial} guardado. Especialidades: ${prof.especialidades.join(', ')}`,
      prof.id
    );
  };

  const handleDeleteProfesional = async (profId: string) => {
    const p = profesionales.find((x) => x.id === profId);
    setProfesionales((prev) => prev.filter((x) => x.id !== profId));
    await deleteProfesionalFirestore(profId);
    await logAudit(
      'ELIMINAR_PROFESIONAL',
      'PROFESIONALES',
      `Profesional eliminado: ${p?.nombreComercial || profId}`,
      profId
    );
  };

  const handleAssignProfesionalToInmueble = async (
    inmuebleId: string,
    profesionalId: string,
    accion: 'asignar' | 'desasignar'
  ) => {
    const inm = inmuebles.find((i) => i.id === inmuebleId);
    if (!inm) return;
    const currentList = inm.profesionalesAsignados || [];
    const updatedList =
      accion === 'asignar'
        ? Array.from(new Set([...currentList, profesionalId]))
        : currentList.filter((id) => id !== profesionalId);

    const updatedInm: Inmueble = {
      ...inm,
      profesionalesAsignados: updatedList,
      updatedAt: new Date().toISOString(),
    };

    setInmuebles((prev) => prev.map((i) => (i.id === inm.id ? updatedInm : i)));
    // UX-3: resultado real de la asignación (antes el booleano se descartaba).
    // `ejecutarOperacion` ya considera fallo un retorno `false` (contrato B5).
    const { ok: asignacionOk } = await ejecutarOperacion({
      accion: () => saveInmuebleFirestore(updatedInm),
      mensajeExito:
        accion === 'asignar' ? 'Profesional asignado al inmueble.' : 'Profesional desasignado del inmueble.',
      mensajeError: 'No se ha podido actualizar la asignación del profesional.',
      origenesDatos: ['inmuebles'],
    });
    if (!asignacionOk) return;
    await logAudit(
      accion === 'asignar' ? 'ASIGNAR_PROFESIONAL_INMUEBLE' : 'DESASIGNAR_PROFESIONAL_INMUEBLE',
      'INMUEBLES',
      `Profesional ${profesionalId} ${accion === 'asignar' ? 'asignado a' : 'desvinculado de'} ${inm.titulo}`,
      inmuebleId
    );
  };

  // --- HANDLERS FOR ENLACES DE REGISTRO ---
  const handleSaveEnlaceRegistro = async (enlace: EnlaceRegistro) => {
    if (esInvitacionNominalPropietario(enlace)) {
      await emitirInvitacionNominalFirestore(enlace); // enlace + auditoría atómicos; nunca sobreescribir
      setEnlacesRegistro((prev) => [enlace, ...prev.filter(e => e.id !== enlace.id)]);
      return;
    }
    await saveEnlaceRegistroFirestore(enlace); // enlace genérico y evento atómicos si master
    setEnlacesRegistro((prev) => {
      const idx = prev.findIndex((e) => e.id === enlace.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = enlace;
        return next;
      }
      return [enlace, ...prev];
    });
    await logAudit(
      'GUARDAR_ENLACE_REGISTRO',
      'INVITACIONES',
      `Enlace de registro creado/actualizado: ${enlace.textoVisible} (${enlace.tipoPerfil})`,
      enlace.id,
      false // enlace y evento ya confirmados conjuntamente
    );
  };

  const handleDeleteEnlaceRegistro = async (enlaceId: string) => {
    const enlace = enlacesRegistro.find(e => e.id === enlaceId);
    if (enlace && esInvitacionNominalPropietario(enlace)) {
      await resolverInvitacionNominalFirestore(enlaceId, 'REVOCADA');
      setEnlacesRegistro(prev => prev.map(e => e.id === enlaceId ? { ...e, estadoInvitacion: 'REVOCADA', activo: false } : e));
      return; // conservar evidencia; nunca borrar una invitación nominal
    }
    if (!enlace) throw new Error('Enlace inexistente');
    await saveEnlaceRegistroFirestore({...enlace,activo:false});
    setEnlacesRegistro(prev => prev.map(e => e.id === enlaceId ? {...e,activo:false} : e));
  };

  const handleRejectEnlaceRegistro = async (id: string) => {
    await resolverInvitacionNominalFirestore(id, 'RECHAZADA');
    setEnlacesRegistro(prev => prev.map(e => e.id === id ? { ...e, estadoInvitacion: 'RECHAZADA', activo: false } : e));
  };

  // --- HANDLERS FOR ESPECIALIDADES ---
  const handleSaveEspecialidad = async (esp: Especialidad) => {
    setEspecialidades((prev) => {
      const idx = prev.findIndex((e) => e.id === esp.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = esp;
        return next;
      }
      return [...prev, esp];
    });
    await saveEspecialidadFirestore(esp);
    await logAudit('GUARDAR_ESPECIALIDAD', 'ESPECIALIDADES', `Especialidad técnica: ${esp.nombre}`, esp.id);
  };

  const handleDeleteEspecialidad = async (espId: string) => {
    setEspecialidades((prev) => prev.filter((e) => e.id !== espId));
    await deleteEspecialidadFirestore(espId);
    await logAudit('ELIMINAR_ESPECIALIDAD', 'ESPECIALIDADES', `Especialidad eliminada: ${espId}`, espId);
  };

  // --- HANDLER FOR MODULOS CONFIG (FEATURE FLAGS) ---
  const handleToggleModulo = async (key: keyof ModulosConfig) => {
    if (!modulosConfig) return;
    const updated: ModulosConfig = {
      ...modulosConfig,
      [key]: !modulosConfig[key],
      updatedAt: new Date().toISOString(),
    };
    setModulosConfig(updated);
    await saveModulosConfigFirestore(updated);
    await logAudit(
      'MODIFICAR_MODULO',
      'CONFIGURACION',
      `Módulo ${String(key)} ${updated[key] ? 'ACTIVADO' : 'DESACTIVADO'}`
    );
  };

  // --- HANDLER FOR COMPLETING SELF-REGISTRATION ---
  const handleCompleteSelfRegistration = async (
    nuevoUsuario: UsuarioApp,
    propietarioData?: Partial<Propietario>,
    profesionalData?: Partial<Profesional>,
    enlaceUtilizado?: EnlaceRegistro
  ) => {
    // ACCESO-PROPIETARIOS: si el registro ya lo persistió el servicio
    // canónico (registerWithInvitationLink), aquí solo se sincroniza el
    // estado local y la sesión — sin re-guardar ni re-consumir.
    // (La auditoría ya la escribió el servicio.)
    if (!propietarioData && !profesionalData) {
      setUsuarios((prev) => {
        const idx = prev.findIndex((u) => u.id === nuevoUsuario.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = nuevoUsuario;
          return next;
        }
        return [nuevoUsuario, ...prev];
      });
      if (enlaceUtilizado) {
        setEnlacesRegistro((prev) =>
          prev.map((e) =>
            e.id === enlaceUtilizado.id
              ? { ...e, usosActuales: (e.usosActuales || 0) + 1 }
              : e
          )
        );
      }
      setCurrentUser(nuevoUsuario);
      return;
    }

    // Camino histórico: profesional invitado por token de ficha (sin enlace).
    await saveUsuarioFirestore(nuevoUsuario);
    setUsuarios((prev) => [nuevoUsuario, ...prev]);

    // FASE 1.4: crear el espejo de identidad usuarios_auth/{uid} ANTES de la
    // ficha de propietario/profesional, porque las reglas de escritura de esas
    // colecciones resuelven el rol/propietarioId a través de ese documento.
    await syncAuthIndex(nuevoUsuario);

    if (propietarioData && nuevoUsuario.propietarioId) {
      const nuevoProp: Propietario = {
        id: nuevoUsuario.propietarioId,
        nombre: propietarioData.nombre || nuevoUsuario.nombre,
        nifCif: propietarioData.nifCif || 'NO_APORTADO',
        email: nuevoUsuario.email,
        telefono: nuevoUsuario.telefono || '',
        direccion: propietarioData.direccion || '',
        ciudad: propietarioData.ciudad || '',
        codigoPostal: propietarioData.codigoPostal || '',
        tipoPropietario: (propietarioData.tipoPropietario as any) || 'persona_fisica',
        cuentasBancarias: [],
        fechaCreacion: new Date().toISOString(),
        fechaActualizacion: new Date().toISOString(),
      };
      await savePropietarioFirestore(nuevoProp);
      setPropietarios((prev) => [nuevoProp, ...prev]);
    }

    if (profesionalData && nuevoUsuario.profesionalId) {
      const nuevoProf: Profesional = {
        id: nuevoUsuario.profesionalId,
        usuarioId: nuevoUsuario.id,
        nombreComercial: profesionalData.nombreComercial || nuevoUsuario.nombre,
        contactoNombre: profesionalData.contactoNombre || nuevoUsuario.nombre,
        cifNif: profesionalData.cifNif,
        email: nuevoUsuario.email,
        telefono: nuevoUsuario.telefono,
        especialidades: profesionalData.especialidades || [],
        tipo: profesionalData.tipo || 'AUTONOMO',
        zonasServicio: profesionalData.zonasServicio || [{ id: 'z1', provincia: 'Almería' }],
        activo: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveProfesionalFirestore(nuevoProf);
      setProfesionales((prev) => [nuevoProf, ...prev]);
    }

    if (enlaceUtilizado) {
      const updatedEnlace: EnlaceRegistro = {
        ...enlaceUtilizado,
        usosActuales: enlaceUtilizado.usosActuales + 1,
      };
      // El servicio de registro ya consumió el enlace; aquí solo refrescamos UI.
      setEnlacesRegistro((prev) =>
        prev.map((e) => (e.id === updatedEnlace.id ? updatedEnlace : e))
      );
    }

    setCurrentUser(nuevoUsuario);
    await logAudit(
      'AUTO_REGISTRO',
      'AUTENTICACION',
      `Nuevo usuario auto-registrado: ${nuevoUsuario.nombre} (${nuevoUsuario.email}) como ${nuevoUsuario.tipoPerfil}`,
      nuevoUsuario.id
    );
  };

  // BLOQUE E: tras el registro por invitación, el inquilino entra en su portal
  const handleCompleteInquilinoRegistration = (usuario: UsuarioApp) => {
    setActivePublicRegistroInqId(null);
    window.history.pushState({}, '', window.location.pathname);
    setCurrentUser(usuario);
  };

  // REGISTRO AUTÓNOMO: tras el alta sin invitación, el usuario entra
  // directamente en su portal (misma puerta de entrada que el login).
  const handleCompleteRegistroAutonomo = async (usuario: UsuarioApp) => {
    setShowRegistroAutonomo(false);
    window.history.pushState({}, '', window.location.pathname);
    await handleCompleteSelfRegistration(usuario);
    if (usuario.tipoPerfil === 'PROPIETARIO') {
      setActiveSection('propietarios');
    } else if (usuario.tipoPerfil === 'PROFESIONAL') {
      setActiveSection('administracion');
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser(null);
    setShowAuthModal(false);
    setPropietarios([]);
    setCandidatos([]);
    setInmuebles([]);
    setSolicitudes([]);
    setInvitaciones([]);
    setSlots([]);
    setSolicitudesDoc([]);
    setContratos([]);
    setSolicitudesSeguro([]);
    try {
      CLAVES_LOCALSTORAGE_PERSONALES_LEGACY.forEach((clave) => localStorage.removeItem(clave));
    } catch {
      // Sin acceso a localStorage.
    }
  };

  const perfilPrivacidadUsuario = (usuario: UsuarioApp): PerfilPrivacidad => {
    if (usuario.tipoPerfil === 'INQUILINO') return 'INQUILINO';
    if (usuario.tipoPerfil === 'PROPIETARIO') return 'PROPIETARIO';
    if (usuario.tipoPerfil === 'PROFESIONAL') return 'PROFESIONAL';
    return 'GENERAL';
  };

  const handleAceptarPrivacidad = async () => {
    if (!currentUser) return;
    setGuardandoPrivacidad(true);
    setErrorPrivacidad('');
    try {
      const registro = await guardarAceptacionPrivacidadUsuario(currentUser.id);
      setCurrentUser((prev) => (prev ? aplicarAceptacionPrivacidadUsuario(prev, registro) : prev));
    } catch (err) {
      console.error('Error al guardar aceptación de privacidad:', err);
      setErrorPrivacidad('No se pudo guardar tu aceptación. Inténtalo de nuevo en unos segundos.');
    } finally {
      setGuardandoPrivacidad(false);
    }
  };

  // R3: resolución anónima de la ficha pública para /visita, /solicitud y
  // /cuestionario. Solo se toca la colección espejo (un documento por id);
  // la colección `inmuebles` jamás se lee sin sesión.
  useEffect(() => {
    let cancelado = false;
    (async () => {
      setFichaPublicaVista(null);
      if (currentUser) {
        setCargandoFichaPublica(false);
        return;
      }
      if (!activePublicVisitaToken && !activePublicSolicitudToken && !activePublicQuestionnaireToken) {
        setCargandoFichaPublica(false);
        return;
      }
      setCargandoFichaPublica(true);
      try {
        let ficha: FichaPublicaInmueble | null = null;
        if (activePublicVisitaToken) {
          const inv = invitaciones.find((i) => i.token === activePublicVisitaToken);
          if (inv?.inmuebleId) ficha = await getFichaPublicaInmueble(inv.inmuebleId);
        } else if (activePublicSolicitudToken) {
          ficha = await cargarFichaPublicaPorToken(activePublicSolicitudToken);
        } else if (activePublicQuestionnaireToken) {
          const cand = candidatos.find(
            (c) => c.cuestionarioToken === activePublicQuestionnaireToken || c.id === activePublicQuestionnaireToken
          );
          if (cand?.inmuebleId) ficha = await getFichaPublicaInmueble(cand.inmuebleId);
        }
        if (!cancelado) setFichaPublicaVista(ficha);
      } catch {
        if (!cancelado) setFichaPublicaVista(null);
      } finally {
        if (!cancelado) setCargandoFichaPublica(false);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [
    currentUser,
    activePublicVisitaToken,
    activePublicSolicitudToken,
    activePublicQuestionnaireToken,
    invitaciones,
    candidatos,
  ]);

  if (carteraInvitada) return <InvitacionCarteraView enlaceId={carteraInvitada}
    onComplete={usuario => { setCurrentUser(usuario); setCarteraInvitada(null); window.history.replaceState({}, '', window.location.pathname); }}
    onCancel={() => { setCarteraInvitada(null); window.history.replaceState({}, '', window.location.pathname); }} />;

  // BLOQUE E: el perfil INQUILINO solo ve su portal (nunca el ERP)
  if (currentUser?.tipoPerfil === 'INQUILINO') {
    return (
      <>
        <InquilinoPortalShell usuario={currentUser} onLogout={handleLogout} />
        <PoliticaPrivacidadModal
          isOpen={!tienePrivacidadAceptada(currentUser)}
          perfil="INQUILINO"
          modoObligatorio
          onAceptar={handleAceptarPrivacidad}
          guardando={guardandoPrivacidad}
          error={errorPrivacidad}
        />
      </>
    );
  }

  // BLOQUE E: registro público de inquilino por invitación (?registroInq=)
  if (activePublicRegistroInqId) {
    return (
      <RegistroInquilinoView
        enlaceId={activePublicRegistroInqId}
        onComplete={handleCompleteInquilinoRegistration}
        onCancel={() => {
          setActivePublicRegistroInqId(null);
          window.history.pushState({}, '', window.location.pathname);
        }}
      />
    );
  }

  // ACCESO-PROPIETARIOS: activación nominal de propietario (?registroProp=).
  // Lectura directa por ID; no requiere listas cargadas.
  if (activePublicRegistroPropId) {
    return (
      <PortalRegistroView
        token=""
        enlaceId={activePublicRegistroPropId}
        enlaces={[]}
        profesionales={[]}
        especialidades={[]}
        onCompleteRegistro={handleCompleteSelfRegistration}
        onCancel={() => {
          setActivePublicRegistroPropId(null);
          window.history.pushState({}, '', window.location.pathname);
        }}
      />
    );
  }

  // Standalone Registration Portal View (Public Link or Token)
  if (activePublicRegistroToken) {
    return (
      <PortalRegistroView
        token={activePublicRegistroToken}
        enlaces={
          enlaceDirectoRegistro
            ? [
                enlaceDirectoRegistro,
                ...enlacesRegistro.filter((e) => e.id !== enlaceDirectoRegistro.id),
              ]
            : enlacesRegistro
        }
        profesionales={profesionales}
        especialidades={especialidades}
        onCompleteRegistro={handleCompleteSelfRegistration}
        onCancel={() => {
          setActivePublicRegistroToken(null);
          window.history.pushState({}, '', window.location.pathname);
        }}
      />
    );
  }

  // Standalone Candidate Document Submission Portal View (Public URL - Fase 2)
  if (activePublicDocToken) {
    const publicSolDoc = solicitudesDoc.find(
      (s) => s.token === activePublicDocToken || s.id === activePublicDocToken
    );

    if (!publicSolDoc) {
      return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 text-white p-6 rounded-2xl shadow-xl text-center space-y-3 max-w-md">
            <p className="text-base font-bold text-white">Solicitud de documentación no encontrada o enlace caducado</p>
            <p className="text-xs text-slate-400">
              El enlace no es válido o ha expirado. Por favor, contacta con la propiedad o agencia inmobiliaria para solicitar un nuevo acceso.
            </p>
          </div>
        </div>
      );
    }

    // Isolated sanitized representation for candidate portal
    // Guarantees zero leakage of private owner notes or internal scores
    const sanitizedPublicDocData: SolicitudDocPublicData = {
      id: publicSolDoc.id,
      token: publicSolDoc.token,
      candidatoNombre: publicSolDoc.candidatoNombre,
      candidatoTelefono: publicSolDoc.candidatoTelefono,
      inmuebleNombre: publicSolDoc.inmuebleNombre,
      inmuebleCiudad: publicSolDoc.inmuebleCiudad,
      fechaVisita: publicSolDoc.fechaVisita,
      mensajePropietario: publicSolDoc.mensajePropietario,
      documentos: publicSolDoc.documentos,
      estado: publicSolDoc.estado,
      fechaCreacion: publicSolDoc.fechaCreacion,
    };

    return (
      <PortalDocumentacionPublicaView
        solicitud={sanitizedPublicDocData}
        onSubmit={async (updatedDocs, isFinalSubmit) => {
          await handlePublicDocSubmit(publicSolDoc.token, updatedDocs, isFinalSubmit);
        }}
      />
    );
  }

  // Standalone Candidate Visita Booking Portal View (Public URL)
  if (activePublicVisitaToken) {
    return (
      <PortalVisitaPublicaView
        token={activePublicVisitaToken}
        invitaciones={invitaciones}
        slots={slots}
        inmuebles={currentUser ? inmuebles : fichaPublicaVista ? [adaptarFichaAInmuebleVista(fichaPublicaVista)] : []}
        onUpdateInvitacion={(inv) => handleSaveInvitacion(inv)}
        onUpdateSlot={(slot) => handleSaveVisitSlot(slot)}
        onUpdateCandidateState={(candidateId, newState) => {
          handleUpdateStatus(candidateId, newState);
        }}
      />
    );
  }

  // Standalone Candidate Portal View (Public URL)
  if (activePublicSolicitudToken) {
    // R3: anónimo resuelve SOLO la ficha pública (nunca el documento completo).
    const targetInmueble = currentUser
      ? inmuebles.find(
          (i) => i.tokenSolicitud === activePublicSolicitudToken || i.id === activePublicSolicitudToken
        )
      : fichaPublicaVista
        ? adaptarFichaAInmuebleVista(fichaPublicaVista)
        : undefined;

    if (!targetInmueble) {
      if (!currentUser && cargandoFichaPublica) {
        return (
          <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
            <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200 text-center max-w-md">
              <p className="text-sm font-semibold text-slate-700">Cargando ficha del inmueble…</p>
            </div>
          </div>
        );
      }
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200 text-center space-y-3 max-w-md">
            <p className="text-base font-bold text-slate-800">Inmueble no encontrado o enlace caducado</p>
            <p className="text-xs text-slate-500">
              El enlace de candidatura ya no está activo. Por favor, contacta con el anunciante si deseas información sobre la disponibilidad.
            </p>
          </div>
        </div>
      );
    }

    return (
      <PortalSolicitudPublicaView
        inmueble={targetInmueble}
        onCompleteSolicitud={(newSol) => {
          handleSavePublicSolicitud(newSol);
        }}
      />
    );
  }

  // Standalone Public Questionnaire View (Mobile & Desktop)
  if (activePublicQuestionnaireToken) {
    const publicCand = candidatos.find(
      (c) => c.cuestionarioToken === activePublicQuestionnaireToken || c.id === activePublicQuestionnaireToken
    );

    // R3: anónimo usa la ficha pública mínima.
    const publicInmueble = currentUser
      ? inmuebles.find((i) => i.id === publicCand?.inmuebleId)
      : fichaPublicaVista
        ? adaptarFichaAInmuebleVista(fichaPublicaVista)
        : undefined;

    if (!publicCand) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-200 text-center space-y-3 max-w-md">
            <p className="text-base font-bold text-slate-800">Candidatura no encontrada o enlace caducado</p>
            <p className="text-xs text-slate-500">
              El enlace no es válido o ha expirado. Por favor, contacta con el arrendador para recibir un nuevo enlace de cuestionario.
            </p>
          </div>
        </div>
      );
    }

    // Versión sanitizada para el flujo público:
    // Se eliminan completamente las notas privadas y datos internos de evaluación del propietario
    const {
      notasPrivadas: _notasPrivadas,
      documentosAnalizados: _documentosAnalizados,
      informesHistorico: _informesHistorico,
      ultimoInforme: _ultimoInforme,
      scoreEstimado: _scoreEstimado,
      ratioSolvencia: _ratioSolvencia,
      ...sanitizedPublicCand
    } = publicCand;

    return (
      <CuestionarioPublicoView
        candidato={sanitizedPublicCand}
        inmueble={publicInmueble}
        onSubmit={async (updatedCandidateData, respuestas, infoAdic) => {
          await handlePublicQuestionnaireSubmit(publicCand.id, updatedCandidateData, respuestas, infoAdic);
        }}
      />
    );
  }

  const preselectedCount = scopedCandidatos.filter(
    (c) => c.estado === 'preseleccionado' || c.estado === 'visita_reservada' || invitaciones.some((i) => i.candidateId === c.id)
  ).length;

  // --- SEGURIDAD & AUTENTICACIÓN: PUERTA DE ENTRADA OBLIGATORIA (AUTH GUARD) ---
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-slate-100 p-6">
        <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-4 animate-pulse">
          <div className="w-6 h-6 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
        </div>
        <p className="text-sm font-medium text-slate-300">Verificando credenciales de acceso seguro...</p>
        <p className="text-xs text-slate-500 mt-1 font-mono">RentSelect Security & Identity Engine</p>
      </div>
    );
  }

  if (!currentUser) {
    // REGISTRO AUTÓNOMO: alta sin invitación (convive con registro/registroProp/registroInq).
    if (showRegistroAutonomo) {
      return (
        <RegistroAutonomoView
          especialidades={especialidades}
          onComplete={handleCompleteRegistroAutonomo}
          onCancel={() => setShowRegistroAutonomo(false)}
        />
      );
    }
    return (
      <LoginView
        onLoginSuccess={(usuario) => {
          setCurrentUser(usuario);
          if (usuario.tipoPerfil === 'ADMINISTRADOR') {
            setActiveSection('administracion');
          } else if (usuario.tipoPerfil === 'PROPIETARIO') {
            setActiveSection('propietarios');
          } else if (usuario.tipoPerfil === 'PROFESIONAL') {
            setActiveSection('administracion');
          }
        }}
        onOpenRegisterWithToken={(token) => {
          setActivePublicRegistroToken(token);
        }}
        onOpenRegistroAutonomo={() => setShowRegistroAutonomo(true)}
      />
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-100/70 font-sans text-slate-800 flex flex-col md:flex-row antialiased">
      {/* Desktop Sidebar Navigation */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        candidatos={scopedCandidatos}
        inmueblesCount={inmueblesCarteraOperativa.length}
        propietariosCount={scopedPropietarios.length}
        solicitudesCount={solicitudes.length}
        preseleccionadosCount={preselectedCount}
        contratosCount={scopedContratos.length}
        solicitudesSeguroCount={solicitudesSeguro.length}
        cobrosPendientesCount={cobrosPendientesCount}
        morosidadAbiertaCount={morosidadAbiertaCount}
        incidenciasAbiertasCount={incidenciasAbiertasCount}
        currentUser={currentUser}
        onOpenAuthModal={() => setShowAuthModal(true)}
        onLogout={handleLogout}
        usarHubsPropietario={currentUser.tipoPerfil === 'PROPIETARIO'}
      />

      {/* Main App Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {currentUser.roles?.includes('GESTOR_PATRIMONIAL') && <CarterasOnboardingPanel usuario={currentUser} />}
        {/* Mobile Header & Mobile Navigation */}
        <MobileNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          candidatos={scopedCandidatos}
          inmueblesCount={inmueblesCarteraOperativa.length}
          propietariosCount={scopedPropietarios.length}
          solicitudesCount={solicitudes.length}
          preseleccionadosCount={preselectedCount}
          contratosCount={scopedContratos.length}
          solicitudesSeguroCount={solicitudesSeguro.length}
          cobrosPendientesCount={cobrosPendientesCount}
          morosidadAbiertaCount={morosidadAbiertaCount}
          incidenciasAbiertasCount={incidenciasAbiertasCount}
          onAccionAsistente={ejecutarAccionAsistente}
          onConsultarAsistente={consultarAsistente}
          contextoIA={contextoAsistente}
          proveedorIA={proveedorIA}
          accessibleSections={seccionesAccesibles}
          onOpenAddCandidateModal={() => setShowNuevoCandidatoModal(true)}
          currentUser={currentUser}
          onOpenAuthModal={() => setShowAuthModal(true)}
          notificaciones={notificacionesApp}
          onConfirmarCobroBanco={handleConfirmarCobroBanco}
          usarHubsPropietario={currentUser.tipoPerfil === 'PROPIETARIO'}
          onOpenBuscador={currentUser.tipoPerfil === 'PROPIETARIO' ? () => abrirBuscadorAcciones(false) : undefined}
        />

        {/* Desktop Header */}
        <Header
          activeSection={activeSection}
          userProfile={userProfile}
          onSelectSection={setActiveSection}
          onIniciarTutorial={(id) => {
            const t = obtenerTutorial(id);
            if (t) setSesionTutorial(iniciarTutorial(t));
          }}
          onOpenAddCandidateModal={() => setShowNuevoCandidatoModal(true)}
          currentUser={currentUser}
          onOpenAuthModal={() => setShowAuthModal(true)}
          onLogout={handleLogout}
          onAccionAsistente={ejecutarAccionAsistente}
          onConsultarAsistente={consultarAsistente}
          contextoIA={contextoAsistente}
          proveedorIA={proveedorIA}
          accessibleSections={seccionesAccesibles}
          notificaciones={notificacionesApp}
          onConfirmarCobroBanco={handleConfirmarCobroBanco}
          onOpenBuscador={currentUser.tipoPerfil === 'PROPIETARIO' ? () => abrirBuscadorAcciones(false) : undefined}
        />

        {/* BLOQUE 10 · UX-2: fallos de lectura/guardado antes invisibles (sólo consola).
            Las capacidades adicionales (Carteras) se avisan aparte, con su propio
            reintento, y nunca dentro del aviso global de carga de datos. */}
        <AvisoIncidenciasDatos
          incidencias={incidenciasDatos}
          onReintentar={reintentarLecturas}
          onReintentarCapacidad={reintentarCapacidad}
          onDescartar={descartarIncidencia}
          onDescartarTodas={descartarIncidencias}
        />

        {/* Dynamic Section Renderer */}
        <main
          ref={mainRef}
          tabIndex={-1}
          className={`flex-1 p-4 sm:p-6 lg:p-8 ${currentUser.tipoPerfil === 'PROPIETARIO' ? 'pb-24' : 'pb-20'} md:pb-8 max-w-7xl w-full mx-auto outline-none`}
        >
          {/* Barra compacta «← Volver a [Área]» cuando PROPIETARIO está dentro de una subpantalla */}
          {currentUser.tipoPerfil === 'PROPIETARIO' && (() => {
            const hubPadre = hubPadreDeSeccion(activeSection);
            if (!hubPadre) return null;
            return (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => setActiveSection(hubPadre.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver a {hubPadre.titulo}</span>
                </button>
              </div>
            );
          })()}

          {/* UX-2: ninguna pantalla afirma «no hay datos» mientras su lectura esté
              pendiente o haya fallado (carga clara / error accionable + Reintentar). */}
          <PuertaEstadoDatos
            estado={estadoDePantalla(activeSection)}
            onReintentar={reintentarLecturas}
          >
          {currentUser.tipoPerfil === 'PROPIETARIO' && esHubPropietario(activeSection) && (
            <HubPropietarioView
              hubId={activeSection}
              onSelectSection={setActiveSection}
              onOpenBuscador={() => abrirBuscadorAcciones(false)}
              onOpenNuevoMovimiento={handleIrANuevoIngresoOGasto}
              onOpenNuevoContratoAnterior={() => setShowModalContratoAnteriorGlobal(true)}
              onOpenNuevoCandidato={() => setShowNuevoCandidatoModal(true)}
              inmuebles={inmueblesCarteraOperativa}
              contratos={scopedContratos}
              cobros={scopedCobros}
              gastos={scopedGastos}
              prestamos={scopedPrestamos}
              titulares={titularesVisibles}
              candidatos={scopedCandidatos}
              preseleccionadosCount={preselectedCount}
              solicitudesSeguro={solicitudesSeguro}
              incidencias={scopedIncidencias}
              polizas={polizasSeguros}
              cobrosPendientesCount={cobrosPendientesCount}
            />
          )}

          {activeSection === 'dashboard' && (
            currentUser.tipoPerfil === 'PROPIETARIO' ? (
              <OwnerPortfolioDashboard
                inmuebles={inmueblesCarteraOperativa}
                contratos={scopedContratos}
                cobros={scopedCobros}
                gastos={scopedGastos}
                prestamos={scopedPrestamos}
                titulares={titularesVisibles}
                titularidades={titularidadesPortfolio}
                onSelectSection={setActiveSection}
                onOpenNuevoMovimiento={handleIrANuevoIngresoOGasto}
                onConfirmarCobroBanco={handleConfirmarCobroBanco}
                loadingMain={estadoDePantalla('dashboard').estado === 'CARGANDO'}
                favoritosSlot={
                  <FavoritosPropietarioBar
                    favoritosIds={favoritosPropietarioIds}
                    onOpenBuscador={abrirBuscadorAcciones}
                    onEjecutarAccion={handleEjecutarAccionBuscador}
                  />
                }
              />
            ) : (
              <DashboardEjecutivoSection
                inmuebles={inmueblesCarteraOperativa}
                contratos={scopedContratos}
                cobros={scopedCobros}
                gastos={scopedGastos}
                candidatos={scopedCandidatos}
                propietarios={scopedPropietarios}
                currentUser={currentUser}
                onSelectSection={setActiveSection}
                onOpenNuevoMovimiento={handleIrANuevoIngresoOGasto}
                cobrosPendientesCount={cobrosPendientesCount}
                loadingMain={estadoDePantalla('dashboard').estado === 'CARGANDO'}
              />
            )
          )}

          {activeSection === 'inicio' && (
            <InicioSection
              candidatos={scopedCandidatos}
              inmuebles={inmueblesCarteraOperativa}
              onSelectCandidate={(cand) => setSelectedCandidateForModal(cand)}
              onSelectSection={setActiveSection}
              onOpenAddCandidateModal={() => setShowNuevoCandidatoModal(true)}
            />
          )}

          {activeSection === 'propietarios' && (
            <>
              {currentUser.tipoPerfil === 'PROPIETARIO' ? (
                <PropietarioPortalSection
                  currentUser={currentUser}
                  inmuebles={scopedInmuebles}
                  profesionales={scopedProfesionales}
                  contratos={scopedContratos}
                  especialidades={especialidades}
                  propietarios={scopedPropietarios}
                  titularesDisponibles={titularesVisibles}
                  liquidaciones={scopedLiquidaciones}
                  resumenMorosidad={morosidadResumenPropietario}
                  gastos={scopedGastos}
                  incidencias={scopedIncidencias}
                  candidatos={scopedCandidatos}
                  invitaciones={invitaciones}
                  solicitudesSeguro={solicitudesSeguro}
                  polizas={polizasSeguros}
                  onNavigateSection={(sec) => setActiveSection(sec)}
                  onOpenCrearProfesionalModal={(prof) => {
                    setSelectedProfForEdit(prof);
                    setShowCrearProfesionalModal(true);
                  }}
                  onSaveProfesional={handleSaveProfesional}
                  onSavePropietario={handleSavePropietario}
                  onSaveGasto={handleSaveGasto}
                  onSaveContrato={handleSaveContrato}
                  onUpdateInmueble={handleUpdateInmueble}
                  onNavigateToInmueble={() => setActiveSection('inmuebles')}
                  // AUDITORÍA UX PROPIETARIO (2026-09-29 · FASE 11): alta de vivienda
                  // alcanzable desde el portal con la titularidad propia en contexto
                  // (misma ruta contextual ya existente `propietarioContextoAltaId`).
                  onCrearInmueble={() => {
                    if (currentUser?.propietarioId) {
                      setAltaInmuebleDesdePropietarioId(currentUser.propietarioId);
                    }
                    setActiveSection('inmuebles');
                  }}
                />
              ) : (
                renderPropietariosTitulares()
              )}
              {/* INC-06 — fichas patrimoniales persistentes e importación
                  controlada (destino explícito, preview dry-run, auditoría). */}
              <PantallaPatrimonial
                propietarios={scopedPropietarios}
                usuarioActual={currentUser}
                onCrearPropietario={handleSavePropietario}
              />
            </>
          )}

          {/* PROPIETARIOS / TITULARES para el PROPIETARIO: misma pantalla. Crea y mantiene la SUYA y
              TANTAS fichas de titular como necesite dentro de su ámbito (sin tope; las Rules
              comprueban el ámbito, no la cantidad). El ADMINISTRADOR llega a la misma pantalla por
              `propietarios`. */}
          {activeSection === 'titulares' && renderPropietariosTitulares()}

          {activeSection === 'preseleccionados' && (
            <PreseleccionadosSection
              candidatos={scopedCandidatos}
              inmuebles={inmueblesCarteraOperativa}
              invitaciones={invitaciones}
              solicitudes={solicitudes}
              slots={slots}
              solicitudesDoc={solicitudesDoc}
              contratos={scopedContratos}
              onSaveInvitacion={handleSaveInvitacion}
              onOpenPublicVisita={(token) => setActivePublicVisitaToken(token)}
              onOpenConfigurarAgenda={(inmId) => {
                setSelectedInmuebleForAgenda(inmId);
                setShowCrearAgendaModal(true);
              }}
              onOpenCrearSolicitudDoc={(cand, inm, inv) => {
                setCandidateForCrearDocModal({ candidato: cand, inmueble: inm, invitacion: inv });
              }}
              onOpenDetalleSolicitudDoc={(solDoc) => {
                setSelectedSolicitudDocForDetail(solDoc);
              }}
              onOpenFormalizarModal={handleOpenFormalizarModal}
            />
          )}

          {activeSection === 'seguro_impago' && (
            <SeguroImpagoSection
              solicitudesSeguro={solicitudesSeguro}
              aseguradoras={aseguradoras}
              candidatos={scopedCandidatos}
              inmuebles={scopedInmuebles}
              onOpenCrearModal={() => handleOpenCrearSeguroModal()}
              onOpenConfigModal={
                currentUser?.tipoPerfil === 'ADMINISTRADOR'
                  ? () => setShowConfigAseguradorasModal(true)
                  : undefined
              }
              onOpenDetalleModal={(sol) => setSelectedSolicitudSeguroForDetail(sol)}
              onDeleteSolicitud={handleDeleteSolicitudSeguro}
            />
          )}

          {activeSection === 'formalizacion' && (
            <FormalizacionSection
              contratos={scopedContratos}
              inmuebles={scopedInmuebles}
              candidatos={scopedCandidatos}
              solicitudesDoc={solicitudesDoc}
              userProfile={userProfile}
              currentUser={usuarioConAmbitoAlquiler}
              onOpenFormalizarModal={handleOpenFormalizarModal}
              onDeleteContrato={handleDeleteContrato}
              onRecomercializarContrato={(c) => handleRecomercializarInmueble(c.inmuebleId, c.id)}
              onSaveContrato={async (c) => { await handleSaveContrato(c); }}
              onPersistirFinalizacion={handlePersistirCicloContrato}
              puedeEscribirContrato={(c) => canWriteContrato(usuarioConAmbitoAlquiler, c)}
            />
          )}

          {activeSection === 'cobros' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-3">
                <div className="text-xs text-slate-600">
                  ¿Un inquilino te ha enviado una captura o justificante de ingreso? Compruébalo y regístralo automáticamente como <strong>pendiente de corroborar con el banco</strong>.
                </div>
                <button
                  type="button"
                  onClick={() => setShowVerificarJustificanteModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Comprobar justificante de pago
                </button>
              </div>
              <IngresosYGastosSection
                contratos={scopedContratos}
                cobros={scopedCobros}
                gastos={scopedGastos}
                recurrentes={scopedRecurrentes}
                prestamos={scopedPrestamos}
                inmuebles={scopedInmuebles}
                propietarios={scopedPropietarios}
                currentUser={usuarioConAmbitoAlquiler}
                vistaInicial="movimientos"
                abrirNuevoAlEntrar={abrirNuevoMovimientoSeq}
                onConsumedAbrirNuevo={() => setAbrirNuevoMovimientoSeq(0)}
                onSaveContrato={handleSaveContrato}
                puedeEditarContrato={(c) => canWriteContrato(usuarioConAmbitoAlquiler, c)}
                onSaveGasto={handleSaveGasto}
                onDeleteGasto={handleDeleteGasto}
                onSaveRecurrente={handleSaveRecurrente}
                onDeleteRecurrente={handleDeleteRecurrente}
                onSavePrestamo={handleSavePrestamo}
                onDeletePrestamo={handleDeletePrestamo}
                onUpdateInmueble={handleUpdateInmueble}
                onNavigateToInmueble={() => setActiveSection('inmuebles')}
              />
            </div>
          )}

          {showVerificarJustificanteModal && (
            <VerificarJustificanteModal
              abierto={showVerificarJustificanteModal}
              onCerrar={() => setShowVerificarJustificanteModal(false)}
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              currentUser={currentUser}
              onGuardarContrato={handleSaveContrato}
              onExito={(msg) => avisarOperacion({ tipo: 'exito', mensaje: msg })}
            />
          )}

          {/* BLOQUE C — Morosidad: recobro y expediente (solo administración; el propietario
              ve el resumen mínimo en su portal). */}
          {activeSection === 'morosidad' && currentUser.tipoPerfil === 'ADMINISTRADOR' && (
            <MorosidadSection
              expedientes={scopedMorosidad}
              compromisos={scopedMorosidadCompromisos}
              politicas={morosidadPoliticas}
              contratos={contratos}
              inmuebles={scopedInmuebles}
              propietarios={propietarios}
              currentUser={currentUser}
              contexto={morosidadContexto}
              onSavePolitica={handleSaveMorosidadPolitica}
              esAdmin
              resumenPropietario={morosidadResumenPropietario}
            />
          )}

          {/* BLOQUE B — Tesorería: administración completa / portal propietario */}
          {activeSection === 'tesoreria' && (
            currentUser.tipoPerfil === 'ADMINISTRADOR' ? (
              <TesoreriaSection
                contratos={contratos}
                inmuebles={scopedInmuebles}
                propietarios={scopedPropietarios}
                liquidaciones={tesoreriaLiquidaciones}
                gastos={tesoreriaGastos}
                ordenes={tesoreriaOrdenesPago}
                ficheros={tesoreriaFicherosSepa}
                mandatos={tesoreriaMandatosSepa}
                trabajos={tesoreriaTrabajos}
                movimientosBancarios={tesoreriaSesionConciliacion.movimientos}
                propuestasConciliacion={tesoreriaSesionConciliacion.propuestas}
                gastosCanonicos={scopedGastos}
                currentUser={currentUser}
                onSaveLiquidacion={handleSaveTesoreriaLiquidacion}
                onSaveGasto={handleSaveTesoreriaGasto}
                onDeleteGasto={handleDeleteTesoreriaGasto}
                onSaveOrdenPago={handleSaveTesoreriaOrdenPago}
                onSaveFicheroSepa={handleSaveTesoreriaFicheroSepa}
                onSaveMandato={handleSaveTesoreriaMandatoSepa}
                onSaveContratos={handleSaveContratosBatch}
              />
            ) : currentUser.tipoPerfil === 'PROPIETARIO' ? (
              <PropietarioPortalSection
                currentUser={currentUser}
                inmuebles={scopedInmuebles}
                profesionales={scopedProfesionales}
                contratos={scopedContratos}
                especialidades={especialidades}
                propietarios={scopedPropietarios}
                titularesDisponibles={titularesVisibles}
                liquidaciones={scopedLiquidaciones}
                resumenMorosidad={morosidadResumenPropietario}
                gastos={scopedGastos}
                incidencias={scopedIncidencias}
                onOpenCrearProfesionalModal={(prof) => {
                  setSelectedProfForEdit(prof);
                  setShowCrearProfesionalModal(true);
                }}
                onSaveProfesional={handleSaveProfesional}
                onSavePropietario={handleSavePropietario}
                onSaveGasto={handleSaveGasto}
                onSaveContrato={handleSaveContrato}
                onUpdateInmueble={handleUpdateInmueble}
                onNavigateToInmueble={() => setActiveSection('inmuebles')}
              />
            ) : null
          )}

          {activeSection === 'gastos' && (
            <IngresosYGastosSection
              contratos={scopedContratos}
              cobros={scopedCobros}
              gastos={scopedGastos}
              recurrentes={scopedRecurrentes}
              prestamos={scopedPrestamos}
              inmuebles={scopedInmuebles}
              propietarios={scopedPropietarios}
              currentUser={usuarioConAmbitoAlquiler}
              vistaInicial="movimientos"
              onSaveContrato={handleSaveContrato}
              puedeEditarContrato={(c) => canWriteContrato(usuarioConAmbitoAlquiler, c)}
              onSaveGasto={handleSaveGasto}
              onDeleteGasto={handleDeleteGasto}
              onSaveRecurrente={handleSaveRecurrente}
              onDeleteRecurrente={handleDeleteRecurrente}
              onSavePrestamo={handleSavePrestamo}
              onDeletePrestamo={handleDeletePrestamo}
              onUpdateInmueble={handleUpdateInmueble}
              onNavigateToInmueble={() => setActiveSection('inmuebles')}
            />
          )}

          {activeSection === 'financiacion' && (
            <FinanciacionSection
              inmuebles={scopedInmuebles}
              propietarios={scopedPropietarios}
              currentUser={currentUser}
            />
          )}

          {activeSection === 'fiscal' && (
            <FiscalidadSection
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              gastos={scopedGastos}
              currentUser={currentUser}
              onNavigateToInmueble={() => setActiveSection('inmuebles')}
              onSaveContrato={handleSaveContrato}
            />
          )}

          {activeSection === 'informes' && (
            <InformesSection
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              gastos={scopedGastos}
              currentUser={currentUser}
            />
          )}

          {activeSection === 'conciliacion' && (
            <ConciliacionBancariaSection
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              gastos={scopedGastos}
              cobros={scopedCobros}
              currentUser={currentUser}
            />
          )}

          {activeSection === 'facturacion' && (
            <FacturacionSection
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              propietarios={scopedPropietarios}
              currentUser={currentUser}
            />
          )}

          {activeSection === 'polizas' && (
            <PolizasSegurosSection
              inmuebles={scopedInmuebles}
              propietarios={scopedPropietarios}
              currentUser={currentUser || undefined}
              modo={currentUser?.tipoPerfil === 'PROPIETARIO' ? 'PROPIETARIO' : 'ADMIN'}
              inmuebleFiltro={filtroPolizasInmuebleId}
            />
          )}

          {activeSection === 'actas' && (
            <ActasSection
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              currentUser={currentUser || undefined}
            />
          )}

          {activeSection === 'recomercializacion' && (
            <RecomercializacionSection
              expedientes={scopedExpedientesRecomerc}
              inmuebles={inmueblesCarteraOperativa}
              contratos={scopedContratos}
              profesionales={scopedProfesionales}
              currentUser={currentUser}
              inmobiliarias={inmobiliariasDirectorio}
              propuestas={propuestasInmobiliaria}
              leads={leadsInmobiliarios}
              contextoNuevo={nuevoExpedienteCtx}
              onConsumirContexto={() => setNuevoExpedienteCtx(null)}
              onCreate={handleSaveExpedienteRecomerc}
              onGuardar={handleSaveExpedienteRecomerc}
              onEliminar={handleDeleteExpedienteRecomerc}
              onGuardarInmobiliaria={handleSaveInmobiliaria}
              onEliminarInmobiliaria={handleDeleteInmobiliaria}
              onGuardarPropuesta={handleSavePropuestaInmobiliaria}
              onGuardarLead={handleSaveLeadInmobiliario}
              onCerrarCiclo={handleCerrarExpedienteRecomerc}
            />
          )}

          {activeSection === 'inquilinos' && currentUser.tipoPerfil === 'ADMINISTRADOR' && (
            <InquilinosSection
              currentUser={currentUser}
              contratos={contratos}
              inmuebles={inmuebles}
              usuarios={usuarios}
            />
          )}

          {activeSection === 'suministros' &&
            (currentUser.tipoPerfil === 'ADMINISTRADOR' ? (
              <SuministrosSection currentUser={currentUser} inmuebles={inmuebles} />
            ) : currentUser.tipoPerfil === 'PROPIETARIO' ? (
              <SuministrosSection currentUser={currentUser} inmuebles={scopedInmuebles} />
            ) : null)}

          {activeSection === 'incidencias' && (
            <IncidenciasSection
              inmuebles={scopedInmuebles}
              propietarios={scopedPropietarios}
              contratos={scopedContratos}
              profesionales={scopedProfesionales}
              currentUser={currentUser}
            />
          )}

          {activeSection === 'operaciones' && (
            <OperacionesSection
              inmuebles={scopedInmuebles}
              propietarios={scopedPropietarios}
              profesionales={scopedProfesionales}
              gastos={scopedGastos}
              currentUser={currentUser}
              onSelectSection={setActiveSection}
            />
          )}

          {activeSection === 'inversion' && (
            <InversionSection
              inmuebles={scopedInmuebles}
              currentUser={currentUser}
              onAddInmueble={handleAddInmueble}
            />
          )}

          {activeSection === 'inmuebles' && (
            <InmueblesSection
              inmuebles={scopedInmuebles}
              candidatos={scopedCandidatos}
              propietarios={titularesVisibles}
              slots={slots}
              invitaciones={invitaciones}
              onSelectCandidate={(cand) => setSelectedCandidateForModal(cand)}
              onBajaInmueble={handleBajaInmueble}
              puedeDarDeBaja={(inm) => puedeDarDeBajaInmueble(ambitoEscrituraInmuebles, inm)}
              puedeLeerTitularidades={(inm) => puedeLeerTitularidadesInmueble(ambitoEscrituraInmuebles, inm)}
              puedeEscribirTitularidades={(inm) => tieneEscrituraInmueble(ambitoEscrituraInmuebles, inm)}
              onAddInmueble={handleAddInmueble}
              propietarioContextoAltaId={altaInmuebleDesdePropietarioId}
              onContextoAltaConsumido={() => setAltaInmuebleDesdePropietarioId(null)}
              onUpdateInmueble={handleUpdateInmueble}
              onInmuebleSeleccionado={setInmuebleContextualIA}
              onOpenLinkModal={(inm) => setInmuebleForLinkModal(inm)}
              onOpenConfigurarAgenda={(inmId) => {
                setSelectedInmuebleForAgenda(inmId);
                setShowCrearAgendaModal(true);
              }}
              onDeleteSlot={handleDeleteSlot}
              onDeleteSlotsBatch={handleDeleteSlotsBatch}
              onUpdateSlot={handleUpdateSlot}
              // «Propietarios/Titulares» del alta de inmueble: el ADMINISTRADOR va a `propietarios`; el
              // PROPIETARIO a `titulares` (su `propietarios` es el portal y no tiene ninguna alta).
              onNavigateToPropietarios={() =>
                setActiveSection(currentUser.tipoPerfil === 'PROPIETARIO' ? 'titulares' : 'propietarios')
              }
              onAbrirSeccionGlobal={(seccion, inmuebleId) => {
                if (seccion === 'polizas') setFiltroPolizasInmuebleId(inmuebleId);
                setActiveSection(seccion as SectionType);
              }}
              contratos={scopedContratos}
              profesionales={scopedProfesionales}
              currentUser={currentUser}
              onOpenFormalizarModal={handleOpenFormalizarModal}
              onSaveContrato={handleSaveContrato}
              onFinalizarContrato={handleFinalizarContrato}
              onRecomercializarInmueble={(inmuebleId, contratoAnteriorId) =>
                handleRecomercializarInmueble(inmuebleId, contratoAnteriorId)
              }
            />
          )}

          {(activeSection === 'candidatos' || activeSection === 'solicitudes' || activeSection === 'nuevo_candidato' || activeSection === 'cuestionario') && (
            <CandidatosSection
              candidatos={scopedCandidatos}
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              solicitudes={solicitudes}
              solicitudesDoc={solicitudesDoc}
              invitaciones={invitaciones}
              solicitudesSeguro={solicitudesSeguro}
              onSelectCandidate={(cand) => setSelectedCandidateForModal(cand)}
              onUpdateStatus={handleUpdateStatus}
              onGenerarInforme={(cand) => handleOpenOrGenerateReport(cand)}
              onDeleteCandidate={handleDeleteCandidato}
              onPurgarCandidato={handlePurgarCandidatoRGPD}
              onOpenAddCandidateModal={() => setShowNuevoCandidatoModal(true)}
            />
          )}

          {activeSection === 'analisis' && (
            <AnalisisSection
              candidatos={scopedCandidatos}
              inmuebles={scopedInmuebles}
              initialCandidateId={selectedCandidateForAnalysis?.id}
              onSelectCandidateModal={(cand) => setSelectedCandidateForModal(cand)}
              onGenerarInforme={(cand) => handleOpenOrGenerateReport(cand)}
            />
          )}

          {activeSection === 'datos' && (
            <DatosSection
              inmuebles={scopedInmuebles}
              propietarios={titularesVisibles}
              contratos={scopedContratos}
              gastos={scopedGastos}
              usuario={currentUser}
              esAdmin={currentUser?.tipoPerfil === 'ADMINISTRADOR'}
              permitirMigracionRentasync={modulosConfig?.permitirMigracionRentasync !== false}
              onIrATitulares={() =>
                setActiveSection(currentUser?.tipoPerfil === 'PROPIETARIO' ? 'titulares' : 'propietarios')
              }
            />
          )}

          {activeSection === 'configuracion' && (
            <ConfiguracionSection
              userProfile={userProfile}
              currentUser={currentUser}
              candidatos={scopedCandidatos}
              inmuebles={scopedInmuebles}
              contratos={scopedContratos}
              solicitudes={solicitudes}
              solicitudesDoc={solicitudesDoc}
              invitaciones={invitaciones}
              solicitudesSeguro={solicitudesSeguro}
              polizas={polizasSeguros}
              onUpdateProfile={(updated) => setUserProfile(updated)}
              onImportData={handleImportData}
              onOpenConfigAseguradoras={() => setShowConfigAseguradorasModal(true)}
              onPurgarCandidato={handlePurgarCandidatoRGPD}
              onSolicitudRGPDActualizada={(solicitud) =>
                setCurrentUser((prev) =>
                  prev ? { ...prev, solicitudBorradoRGPD: solicitud } : prev
                )
              }
            />
          )}

          {activeSection === 'ayuda' && (
            <CentroAyudaSection
              usuario={currentUser}
              accessibleSections={seccionesAccesibles}
              contexto={contextoAsistente}
              proveedorIA={proveedorIA}
              onAccionAsistente={ejecutarAccionAsistente}
              onConsultarAsistente={consultarAsistente}
              onIniciarTutorial={(id) => {
                const t = obtenerTutorial(id);
                if (t) setSesionTutorial(iniciarTutorial(t));
              }}
              onSelectSection={setActiveSection}
            />
          )}

          {activeSection === 'administracion' && (
            currentUser.tipoPerfil === 'ADMINISTRADOR' ? (
              <AdminControlCenter
                currentUser={currentUser}
                usuarios={usuarios}
                inmuebles={inmuebles}
                propietarios={propietarios}
                profesionales={profesionales}
                contratos={contratos}
                auditLogs={auditLogs}
                enlacesRegistro={enlacesRegistro}
                especialidades={especialidades}
                modulosConfig={modulosConfig || undefined}
                onLogout={handleLogout}
                onSaveUsuario={handleSaveUsuario}
                onDeleteUsuario={handleDeleteUsuario}
                onBajaUsuario={handleBajaUsuario}
                onSaveEnlaceRegistro={handleSaveEnlaceRegistro}
                onDeleteEnlaceRegistro={handleDeleteEnlaceRegistro}
                onRejectEnlaceRegistro={handleRejectEnlaceRegistro}
                onSaveEspecialidad={handleSaveEspecialidad}
                onDeleteEspecialidad={handleDeleteEspecialidad}
                onSaveModulosConfig={async (cfg) => {
                  await saveModulosConfigFirestore(cfg);
                  setModulosConfig(cfg);
                }}
                onOpenCrearUsuarioModal={(prefill) => {
                  // ACCESO-PROPIETARIOS §1: conservar el propietario
                  // seleccionado (prefill) al abrir el alta de usuario.
                  setSelectedUserForEdit(prefill as UsuarioApp | undefined);
                  setShowCrearUsuarioModal(true);
                }}
                onOpenCrearEnlaceModal={() => {
                  setSelectedEnlaceForEdit(undefined);
                  setShowCrearEnlaceModal(true);
                }}
              />
            ) : currentUser.tipoPerfil === 'PROFESIONAL' ? (
              <ProfesionalPortalSection
                currentUser={currentUser}
                profesional={scopedProfesionales.find((p) => p.id === currentUser.profesionalId || p.usuarioId === currentUser.id) || null}
                inmuebles={inmueblesCarteraOperativa}
                especialidades={especialidades}
                onSaveProfesional={handleSaveProfesional}
              />
            ) : (
              <PropietarioPortalSection
                currentUser={currentUser}
                inmuebles={scopedInmuebles}
                profesionales={scopedProfesionales}
                contratos={scopedContratos}
                especialidades={especialidades}
                propietarios={scopedPropietarios}
                titularesDisponibles={titularesVisibles}
                liquidaciones={scopedLiquidaciones}
                resumenMorosidad={morosidadResumenPropietario}
                gastos={scopedGastos}
                incidencias={scopedIncidencias}
                onOpenCrearProfesionalModal={(prof) => {
                  setSelectedProfForEdit(prof);
                  setShowCrearProfesionalModal(true);
                }}
                onSaveProfesional={handleSaveProfesional}
                onSavePropietario={handleSavePropietario}
                onNavigateToInmueble={() => setActiveSection('inmuebles')}
                onCrearInmueble={() => {
                  if (currentUser?.propietarioId) {
                    setAltaInmuebleDesdePropietarioId(currentUser.propietarioId);
                  }
                  setActiveSection('inmuebles');
                }}
              />
            )
          )}
          </PuertaEstadoDatos>
        </main>
      </div>

      {/* Reusable Candidate Detail Modal Sheet */}
      <CandidateModal
        candidato={selectedCandidateForModal}
        inmuebles={scopedInmuebles}
        solicitudesDoc={solicitudesDoc}
        contratos={scopedContratos}
        onClose={() => setSelectedCandidateForModal(null)}
        onUpdateStatus={handleUpdateStatus}
        onUpdateCandidateDocs={handleUpdateCandidateDocs}
        onGoToAnalysis={(cand) => {
          setSelectedCandidateForAnalysis(cand);
          setActiveSection('analisis');
        }}
        onGenerarInforme={(cand) => handleOpenOrGenerateReport(cand)}
        onDeleteCandidate={handleDeleteCandidato}
        onOpenQuestionnaireSimulation={(candId) => {
          setSelectedCandidateForModal(null);
          const cand = candidatos.find((c) => c.id === candId);
          const token = cand?.cuestionarioToken || candId;
          setActivePublicQuestionnaireToken(token);
        }}
        onRunAiAnalysis={handleRunAiAnalysisQuestionnaire}
        onEnviarCuestionario={(cand) => setCandidateForEnviarModal(cand)}
        onOpenCrearSolicitudDoc={(cand, inm) => {
          setSelectedCandidateForModal(null);
          setCandidateForCrearDocModal({ candidato: cand, inmueble: inm });
        }}
        onOpenDetalleSolicitudDoc={(solDoc) => {
          setSelectedCandidateForModal(null);
          setSelectedSolicitudDocForDetail(solDoc);
        }}
        onOpenFormalizarModal={handleOpenFormalizarModal}
      />

      {/* Formalizar Contrato Modal (Fase 3) */}
      {formalizarModalState.isOpen && formalizarModalState.candidato && (
        <FormalizarContratoModal
          isOpen={formalizarModalState.isOpen}
          onClose={() => setFormalizarModalState({ isOpen: false, candidato: null })}
          candidato={formalizarModalState.candidato}
          inmueble={formalizarModalState.inmueble}
          existingContrato={formalizarModalState.contrato}
          solicitudDoc={solicitudesDoc.find((s) => s.candidatoId === formalizarModalState.candidato?.id)}
          userProfile={userProfile}
          propietarios={propietarios}
          onSaveContrato={handleSaveContrato}
        />
      )}

      {/* Crear Solicitud de Documentación Modal (Fase 2) */}
      {candidateForCrearDocModal && (
        <CrearSolicitudDocModal
          isOpen={!!candidateForCrearDocModal}
          onClose={() => setCandidateForCrearDocModal(null)}
          candidato={candidateForCrearDocModal.candidato}
          inmueble={candidateForCrearDocModal.inmueble}
          invitacion={candidateForCrearDocModal.invitacion}
          existingSolicitud={solicitudesDoc.find(
            (s) => s.candidatoId === candidateForCrearDocModal.candidato.id
          )}
          onSaveSolicitud={async (solDoc) => {
            await handleSaveSolicitudDoc(solDoc);
          }}
          onOpenPublicView={(token) => {
            setCandidateForCrearDocModal(null);
            setActivePublicDocToken(token);
          }}
        />
      )}

      {/* Detalle y Validación de Documentación Modal (Fase 2) */}
      {selectedSolicitudDocForDetail && (
        <DetalleSolicitudDocModal
          isOpen={!!selectedSolicitudDocForDetail}
          onClose={() => setSelectedSolicitudDocForDetail(null)}
          solicitud={
            solicitudesDoc.find((s) => s.id === selectedSolicitudDocForDetail.id) ||
            selectedSolicitudDocForDetail
          }
          candidato={candidatos.find((c) => c.id === selectedSolicitudDocForDetail.candidatoId)}
          inmueble={inmuebles.find((i) => i.id === selectedSolicitudDocForDetail.inmuebleId)}
          onUpdateSolicitud={async (updatedSol) => {
            await handleSaveSolicitudDoc(updatedSol);
            setSelectedSolicitudDocForDetail(updatedSol);
          }}
          onUpdateCandidateDocs={(candId, docs) => {
            handleUpdateCandidateDocs(candId, docs);
          }}
          onDeleteSolicitud={async (solId) => {
            setSolicitudesDoc((prev) => prev.filter((s) => s.id !== solId));
            await deleteSolicitudDocFirestore(solId);
            setSelectedSolicitudDocForDetail(null);
          }}
          onOpenPublicView={(token) => {
            setSelectedSolicitudDocForDetail(null);
            setActivePublicDocToken(token);
          }}
        />
      )}

      {/* Enviar Cuestionario Shareable Link Modal */}
      {candidateForEnviarModal && (
        <EnviarCuestionarioModal
          isOpen={!!candidateForEnviarModal}
          onClose={() => setCandidateForEnviarModal(null)}
          candidato={candidateForEnviarModal}
          inmueble={inmuebles.find((i) => i.id === candidateForEnviarModal.inmuebleId)}
          onUpdateCandidateToken={handleUpdateCandidateToken}
          onOpenPublicView={(token) => {
            setCandidateForEnviarModal(null);
            setSelectedCandidateForModal(null);
            setActivePublicQuestionnaireToken(token);
          }}
        />
      )}

      {/* Solicitud Detail Modal */}
      {selectedSolicitudForModal && (
        <SolicitudDetailModal
          solicitud={selectedSolicitudForModal}
          inmueble={inmuebles.find((i) => i.id === selectedSolicitudForModal.inmuebleId)}
          onClose={() => setSelectedSolicitudForModal(null)}
          onUpdateEstado={(solId, newEstado, nota) => {
            handleUpdateSolicitudState(solId, newEstado, nota);
          }}
          onTriggerAiAnalysis={(sol) => {
            handleAiAnalysisSolicitud(sol);
          }}
        />
      )}

      {/* Shareable Solicitud Link Modal for Property */}
      {inmuebleForLinkModal && (
        <CrearEnlaceSolicitudModal
          inmueble={inmuebleForLinkModal}
          onClose={() => setInmuebleForLinkModal(null)}
          onOpenPortal={(inm) => {
            setInmuebleForLinkModal(null);
            const token = inm.tokenSolicitud || `sol-${inm.id}`;
            setActivePublicSolicitudToken(token);
          }}
        />
      )}

      {/* Smart Candidate Report Modal */}
      {selectedCandidateForReport && activeReport && (
        <SmartReportModal
          candidato={selectedCandidateForReport}
          inmueble={inmuebles.find((i) => i.id === selectedCandidateForReport.inmuebleId)}
          report={activeReport}
          historyReports={selectedCandidateForReport.informesHistorico || [activeReport]}
          onClose={() => {
            setSelectedCandidateForReport(null);
            setActiveReport(null);
          }}
          onRegenerateReport={() => {
            handleOpenOrGenerateReport(selectedCandidateForReport, true);
          }}
          onSelectHistoryReport={(selectedHistReport) => {
            setActiveReport(selectedHistReport);
          }}
          onOpenSolvenciaBreakdown={() => {
            const cand = selectedCandidateForReport;
            setSelectedCandidateForReport(null);
            setActiveReport(null);
            setSelectedCandidateForAnalysis(cand);
            setActiveSection('analisis');
          }}
        />
      )}

      {/* Crear / Configurar Agenda Modal */}
      {showCrearAgendaModal && (
        <CrearAgendaVisitasModal
          isOpen={showCrearAgendaModal}
          onClose={() => setShowCrearAgendaModal(false)}
          inmuebles={inmueblesCarteraOperativa}
          candidatos={candidatos}
          existingSlots={slots}
          existingInvitaciones={invitaciones}
          selectedInmuebleIdDefault={selectedInmuebleForAgenda}
          onSaveSlots={(newSlots) => {
            setSlots(newSlots);
            saveAgendaSlotsFirestore(newSlots);
          }}
          onSaveInvitacion={(newInv) => {
            handleSaveInvitacion(newInv);
          }}
        />
      )}

      {/* CAPA TRANSVERSAL §6 (Fase 1): reproductor de tutorial (no bloquea la pantalla) */}
      {sesionTutorial && tutorialActivo && currentUser && (
        <TutorialPlayer
          tutorial={tutorialActivo}
          sesion={sesionTutorial}
          contexto={contextoDesdeUsuario(currentUser, activeSection, { accessibleSections: seccionesAccesibles })}
          onCambio={setSesionTutorial}
          onNavegar={(r) => setActiveSection(r as SectionType)}
          onCerrar={() => setSesionTutorial(null)}
          servicio={servicioProgresoTutoriales}
        />
      )}

      {/* Nuevo Candidato Modal */}
      {showNuevoCandidatoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto animate-fadeIn">
          <div ref={dialogoNuevoCandidato.refDialogo} {...dialogoNuevoCandidato.propsDialogo} className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col border border-slate-200">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-sm">Registrar Nuevo Candidato</h3>
              </div>
              <button
                onClick={() => setShowNuevoCandidatoModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50/50">
              <NuevoCandidatoSection
                inmuebles={inmueblesCarteraOperativa}
                onAddCandidato={handleAddCandidato}
                onSelectSection={(sec) => {
                  setShowNuevoCandidatoModal(false);
                  if (sec && sec !== 'nuevo_candidato') {
                    setActiveSection(sec);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Crear Solicitud de Seguro de Impago Modal */}
      {showCrearSeguroModal && (
        <CrearSolicitudSeguroModal
          candidato={candidateForCrearSeguro}
          inmueble={inmuebleForCrearSeguro}
          candidatosList={candidatos}
          inmueblesList={inmueblesCarteraOperativa}
          aseguradoras={aseguradoras}
          onClose={() => {
            setShowCrearSeguroModal(false);
            setCandidateForCrearSeguro(null);
            setInmuebleForCrearSeguro(null);
          }}
          onCrearSolicitud={async (nuevaSol) => {
            await handleSaveSolicitudSeguro(nuevaSol);
            setSelectedSolicitudSeguroForDetail(nuevaSol);
          }}
        />
      )}

      {/* Detalle y Tramitación de Solicitud de Seguro Modal */}
      {selectedSolicitudSeguroForDetail && (
        <DetalleSolicitudSeguroModal
          solicitud={selectedSolicitudSeguroForDetail}
          aseguradoras={aseguradoras}
          onClose={() => setSelectedSolicitudSeguroForDetail(null)}
          onUpdateSolicitud={async (updatedSol) => {
            await handleSaveSolicitudSeguro(updatedSol);
          }}
        />
      )}

      {/* Configuración de Aseguradoras Modal */}
      {showConfigAseguradorasModal && (
        <ConfiguracionAseguradorasModal
          aseguradoras={aseguradoras}
          gmailConfig={gmailConfig}
          onClose={() => setShowConfigAseguradorasModal(false)}
          onSaveAseguradora={handleSaveAseguradora}
          onSaveAllAseguradoras={handleSaveAllAseguradoras}
          onDeleteAseguradora={handleDeleteAseguradora}
          onSaveGmailConfig={handleSaveGmailConfig}
        />
      )}

      {/* Selector de Sesión y Autenticación Modal */}
      {showAuthModal && (
        <AuthModal
          currentUser={currentUser}
          onLogout={handleLogout}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {/* Crear o Editar Usuario del Sistema Modal */}
      {showCrearUsuarioModal && (
        <CrearUsuarioModal
          usuarioParaEditar={selectedUserForEdit}
          inmuebles={inmuebles}
          propietarios={propietarios}
          operador={currentUser ? { id: currentUser.id, email: currentUser.email } : null}
          onSave={async (u) => {
            await handleSaveUsuario(u);
            setShowCrearUsuarioModal(false);
            setSelectedUserForEdit(undefined);
          }}
          onClose={() => {
            setShowCrearUsuarioModal(false);
            setSelectedUserForEdit(undefined);
          }}
        />
      )}

      {/* Crear o Editar Profesional Modal */}
      {showCrearProfesionalModal && currentUser && (
        <CrearProfesionalModal
          profesionalParaEditar={selectedProfForEdit}
          especialidades={especialidades}
          inmueblesDisponibles={inmueblesCarteraOperativa}
          currentUser={currentUser}
          onSave={async (p) => {
            await handleSaveProfesional(p);
            setShowCrearProfesionalModal(false);
            setSelectedProfForEdit(undefined);
          }}
          onClose={() => {
            setShowCrearProfesionalModal(false);
            setSelectedProfForEdit(undefined);
          }}
        />
      )}

      {/* Crear o Editar Enlace de Registro Público Modal */}
      {showCrearEnlaceModal && (
        <CrearEnlaceRegistroModal
          enlaceParaEditar={selectedEnlaceForEdit}
          usuarios={usuarios}
          propietarios={propietarios}
          onSave={async (e) => {
            await handleSaveEnlaceRegistro(e);
            setShowCrearEnlaceModal(false);
            setSelectedEnlaceForEdit(undefined);
          }}
          onClose={() => {
            setShowCrearEnlaceModal(false);
            setSelectedEnlaceForEdit(undefined);
          }}
        />
      )}

      {/* Buscador instantáneo «¿Qué quieres hacer?» y favoritos configurables (PROPIETARIO) */}
      {currentUser?.tipoPerfil === 'PROPIETARIO' && (
        <BuscadorAccionesModal
          abierto={showBuscadorAcciones}
          modoPersonalizarInicial={buscadorModoPersonalizar}
          onCerrar={() => setShowBuscadorAcciones(false)}
          inmuebles={inmueblesCarteraOperativa}
          contratos={scopedContratos}
          favoritosIds={favoritosPropietarioIds}
          recientesIds={recientesPropietarioIds}
          onToggleFavorito={handleToggleFavoritoPropietario}
          onEjecutarAccion={handleEjecutarAccionBuscador}
          onIrASeccion={setActiveSection}
        />
      )}

      {/* Alta rápida de contrato anterior accesible desde el buscador o hub Alquiler */}
      {showModalContratoAnteriorGlobal && currentUser && (
        <GestionContratoHistoricoModal
          modo="HISTORICO"
          abierto={showModalContratoAnteriorGlobal}
          onCerrar={() => setShowModalContratoAnteriorGlobal(false)}
          inmuebles={inmueblesCarteraOperativa}
          currentUser={currentUser}
          onGuardarContrato={async (nuevoContrato) => {
            await handleSaveContrato(nuevoContrato);
          }}
        />
      )}

      {/* Aceptación obligatoria de política de privacidad (todos los perfiles autenticados) */}
      {currentUser && !tienePrivacidadAceptada(currentUser) && (
        <PoliticaPrivacidadModal
          isOpen
          perfil={perfilPrivacidadUsuario(currentUser)}
          modoObligatorio
          onAceptar={handleAceptarPrivacidad}
          guardando={guardandoPrivacidad}
          error={errorPrivacidad}
        />
      )}
    </div>
  );
}
