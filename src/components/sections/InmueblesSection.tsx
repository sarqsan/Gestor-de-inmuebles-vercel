import React, { useEffect, useRef, useState, useMemo } from 'react';
import { cabecerasIA } from '../../lib/clienteIA';
import { calcularAmortizacionAnualOrientativa } from '../../utils/deducibilidadEngine';
import {
  Inmueble,
  Candidato,
  VisitSlot,
  InvitacionVisita,
  DatosCatastrales,
  DatosFiscalesInmueble,
  PropietarioFiscal,
  Propietario,
  CuentaBancariaPropietario,
  ContratoFormalizacion,
  CobroPeriodo,
  EstadoCobroAlquiler,
  UsuarioApp,
  Profesional,
  Gasto,
} from '../../types';
import { MantenimientoInmueblePanel } from '../mantenimiento/MantenimientoInmueblePanel';
import { ReformasInmueblePanel } from '../reformas/ReformasInmueblePanel';
import { FichaTecnicaInventarioPanel } from '../FichaTecnicaInventarioPanel';
import { HabitacionesInmueblePanel } from '../HabitacionesInmueblePanel';
import { PublicacionInmueblesPanel } from '../PublicacionInmueblesPanel';
import { CentroOperativoInmueblePanel } from '../inmueble/CentroOperativoInmueblePanel';
import { PanelTitularidadesInmueble } from '../titularidades/PanelTitularidadesInmueble';
import { BajaInmuebleModal } from '../modals/BajaInmuebleModal';
import {
  GestionContratoHistoricoModal,
  ModoGestionContrato,
} from '../modals/GestionContratoHistoricoModal';
import { GestionImagenesModal } from '../GestionImagenesModal';
import { VerAgendaInmuebleModal } from '../VerAgendaInmuebleModal';
import { getInmuebleCoverUrl } from '../../utils/imageUtils';
import { validarCoherenciaTitularidad } from '../../lib/titularidadInmueble';
import { analizarLegadoTitularidad } from '../../lib/legadoTitulares';
import {
  MENSAJE_TITULAR_NO_EXISTE_SECCION,
  filtrarTitularesLocales,
  resumenTitular,
} from '../../lib/titularesModelo';
import {
  MENSAJE_TITULAR_INEXISTENTE,
  fiscalDesdePropietario,
  resolverTitularesAlta,
  type TitularesAltaInmueble,
} from '../../lib/altaInmuebleTitulares';
import { getFormalizacionEstadoInfo } from '../../utils/contratoEngine';
import { avisoCicloPatrimonial, claseCicloPatrimonial } from '../../utils/fichaInmueblePresentacion';
import { inmuebleDadoDeBaja, type SolicitudBaja } from '../../utils/cicloPatrimonialEngine';
import { inmueblesDadosDeBaja, inmueblesOperativos } from '../../utils/bajaPatrimonialInmueble';
import {
  obtenerCobrosInmueble,
  calcularResumenCobros,
  registrarPagoPeriodo,
  MESES_NOMBRES,
} from '../../utils/cobrosEngine';
import {
  formatEuro,
  formatDate,
  getCandidateStatusLabel,
  getCandidateStatusBadgeStyle,
} from '../../utils/formatters';
import {
  Building2,
  Users,
  MapPin,
  Tag,
  Bed,
  Bath,
  Maximize2,
  CheckCircle2,
  Clock,
  Filter,
  Search,
  ChevronRight,
  ArrowLeft,
  Phone,
  Mail,
  User,
  Plus,
  X,
  AlertTriangle,
  Sparkles,
  Upload,
  Camera,
  Image as ImageIcon,
  Link as LinkIcon,
  Edit,
  FileText,
  CalendarCheck,
  ShieldCheck,
  CreditCard,
  Building,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Info,
  Check,
  FileCheck2,
  Landmark,
  FileSignature,
  History,
  Calendar,
  Archive,
  RefreshCw,
  UserCheck,
  Receipt,
  Banknote,
  AlertCircle,
  Paperclip,
  TrendingUp,
  UserMinus,
} from 'lucide-react';
import { confirmar } from '../../feedback/confirmacion';
import { ejecutarOperacion } from '../../feedback/operaciones';
import { ErrorCampo, ResumenErrores, claseEntrada } from '../formularios/CampoFormulario';
import { hayErrores, resumenErrores, validarFormulario } from '../../formularios/validacion';
import { useDialogoAccesible } from '../../accesibilidad/dialogo';
import type { ErroresFormulario } from '../../formularios/validacion';
import { avisarOperacion } from '../../feedback/canalFeedback';
import { propsInteraccion } from '../../accesibilidad/interaccion';

interface InmueblesSectionProps {
  inmuebles: Inmueble[];
  candidatos: Candidato[];
  propietarios?: Propietario[];
  profesionales?: Profesional[];
  slots?: VisitSlot[];
  invitaciones?: InvitacionVisita[];
  contratos?: ContratoFormalizacion[];
  currentUser?: UsuarioApp | null;
  onSelectCandidate: (candidato: Candidato) => void;
  /**
   * BAJA PATRIMONIAL (sustituye al borrado físico): cambia el estado del
   * inmueble y conserva todo su histórico. Devuelve `true` sólo si Firestore
   * confirmó la baja; con `false` el inmueble permanece intacto en la interfaz.
   */
  onBajaInmueble?: (inmueble: Inmueble, solicitud: SolicitudBaja) => Promise<boolean>;
  /**
   * Autorización de escritura vigente sobre ese inmueble (espejo de las Rules).
   * Sin ella no se ofrece la baja: un usuario de sólo lectura nunca la ve.
   */
  puedeDarDeBaja?: (inmueble: Inmueble) => boolean;
  /**
   * Alta de inmueble. El segundo argumento lleva los titulares EXISTENTES elegidos
   * (principal primero): el host persiste el inmueble y, DESPUÉS, sus titularidades
   * (`titularidades/{inmuebleId}__{propietarioId}` + índice `titularesIds`). El alta
   * no crea propietarios.
   */
  onAddInmueble?: (inmueble: Inmueble, titulares?: TitularesAltaInmueble) => void;
  onOpenLinkModal?: (inmueble: Inmueble) => void;
  onOpenConfigurarAgenda?: (inmuebleId?: string) => void;
  onUpdateInmueble?: (inmueble: Inmueble) => void;
  onDeleteSlot?: (slotId: string) => void;
  onDeleteSlotsBatch?: (slotIds: string[]) => void;
  onUpdateSlot?: (slot: VisitSlot) => void;
  onNavigateToPropietarios?: () => void;
  /**
   * BLOQUE 1 — navegación contextual desde el centro operativo del inmueble
   * a secciones globales (pólizas, cobros, incidencias, gastos). Enlaza los
   * módulos existentes; no los duplica.
   */
  onAbrirSeccionGlobal?: (seccion: string, inmuebleId?: string) => void;
  onOpenFormalizarModal?: (candidato: Candidato, inmueble?: Inmueble, existingContrato?: ContratoFormalizacion) => void;
  onFinalizarContrato?: (contratoId: string) => Promise<void>;
  onSaveContrato?: (contrato: ContratoFormalizacion) => Promise<void> | void;
  // FASE 3.1: abrir expediente de recomercialización desde el inmueble.
  onRecomercializarInmueble?: (inmuebleId: string, contratoAnteriorId?: string) => void;
  /**
   * Si viene informado, el alta se abre con este propietario ya seleccionado
   * (misma ruta que el desplegable). El alta general no lo envía.
   */
  propietarioContextoAltaId?: string | null;
  /** El padre lo limpia después de aplicarlo, para no repetir la preselección. */
  onContextoAltaConsumido?: () => void;
  /** Contexto local para la ayuda/IA; el host vuelve a validar el ID contra inmuebles acotados. */
  onInmuebleSeleccionado?: (inmuebleId: string | null) => void;
  /**
   * ¿Puede esta persona LEER las titularidades (N-TITULARES) de este inmueble?
   * Espejo de `puedoLeerTitularidadDe` de las Rules; sin él no se solicita
   * ninguna lectura (evita denegaciones evitables).
   */
  puedeLeerTitularidades?: (inmueble: Inmueble) => boolean;
  /**
   * ¿Puede AÑADIR/CERRAR/MODIFICAR las titularidades de este inmueble? Espejo
   * de `puedoEscribirTitularidadDe`; las Rules revalidan cada escritura.
   */
  puedeEscribirTitularidades?: (inmueble: Inmueble) => boolean;
}

export const InmueblesSection: React.FC<InmueblesSectionProps> = ({
  inmuebles,
  candidatos,
  propietarios = [],
  profesionales = [],
  slots = [],
  invitaciones = [],
  contratos = [],
  currentUser,
  onSelectCandidate,
  onBajaInmueble,
  puedeDarDeBaja,
  onAddInmueble,
  onOpenLinkModal,
  onOpenConfigurarAgenda,
  onUpdateInmueble,
  onDeleteSlot,
  onDeleteSlotsBatch,
  onUpdateSlot,
  onNavigateToPropietarios,
  onAbrirSeccionGlobal,
  onOpenFormalizarModal,
  onFinalizarContrato,
  onSaveContrato,
  onRecomercializarInmueble,
  propietarioContextoAltaId,
  onContextoAltaConsumido,
  onInmuebleSeleccionado,
  puedeLeerTitularidades,
  puedeEscribirTitularidades,
}) => {
  const [selectedInmuebleId, setSelectedInmuebleId] = useState<string | null>(null);
  const [filterState, setFilterState] = useState<'todos' | 'disponible' | 'alquilado'>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  /**
   * CICLO PATRIMONIAL: la vista activa muestra por defecto los inmuebles
   * operativos. Los vendidos / dados de baja siguen accesibles desde el
   * histórico (nunca se pierden: no hay borrado).
   */
  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  const [inmuebleABaja, setInmuebleABaja] = useState<Inmueble | null>(null);
  const [gestionImagenesInmueble, setGestionImagenesInmueble] = useState<Inmueble | null>(null);
  const [verAgendaInmueble, setVerAgendaInmueble] = useState<Inmueble | null>(null);
  const seleccionarInmueble = (id: string | null) => {
    setSelectedInmuebleId(id);
    onInmuebleSeleccionado?.(id);
  };

  // Modal State for New Property
  const [showAddModal, setShowAddModal] = useState(false);
  /** La preselección contextual no debe filtrarse al siguiente alta general. */
  const altaAplicoContexto = useRef(false);
  const [newTab, setNewTab] = useState<'general' | 'fiscal'>('general');
  // UX-4: errores por campo (alta y edición) y errores estructurales de titularidad
  // (antes se mostraban con `window.alert`).
  const [erroresAlta, setErroresAlta] = useState<ErroresFormulario>({});
  const [erroresEdicion, setErroresEdicion] = useState<ErroresFormulario>({});
  const [erroresTitularidad, setErroresTitularidad] = useState<string[]>([]);
  const [newDireccion, setNewDireccion] = useState('');
  const [newCiudad, setNewCiudad] = useState('');
  const [newPrecio, setNewPrecio] = useState<number>(850);
  const [newFianza, setNewFianza] = useState<number>(1);
  const [newHabitaciones, setNewHabitaciones] = useState<number>(2);
  const [newBanos, setNewBanos] = useState<number>(1);
  const [newSuperficie, setNewSuperficie] = useState<number>(75);
  const [newEstado, setNewEstado] = useState<'disponible' | 'alquilado'>('disponible');
  const [newDescripcion, setNewDescripcion] = useState('');

  // Image Upload State for New Property
  const [tabImagen, setTabImagen] = useState<'archivo' | 'url'>('archivo');
  const [newImagenUrl, setNewImagenUrl] = useState('');
  const [newImagenPreview, setNewImagenPreview] = useState<string | null>(null);

  // New Property Fiscal & Owner Linking Fields
  const [newSelectedPropId, setNewSelectedPropId] = useState<string>('');
  const [newSelectedCuentaId, setNewSelectedCuentaId] = useState<string>('');
  const [newReferenciaCatastral, setNewReferenciaCatastral] = useState('');
  const [newCodigoPostal, setNewCodigoPostal] = useState('');
  const [newIbanCobro, setNewIbanCobro] = useState('');
  const [newCertificadoEnergetico, setNewCertificadoEnergetico] = useState('');
  const [newNumeroRegistroPropiedad, setNewNumeroRegistroPropiedad] = useState('');
  // Búsqueda LOCAL de titulares del alta (nombre, NIF o ciudad). No crea personas:
  // filtra las fichas existentes que el usuario ya puede ver.
  const [newBusquedaTitular, setNewBusquedaTitular] = useState('');
  // N-TITULARES: otros titulares del inmueble, SIEMPRE existentes (se eligen de la
  // lista de propietarios registrados; el alta no crea personas). El principal es
  // `newSelectedPropId`; el resto, en el orden en que se eligieron.
  const [newTitularesAdicionalesIds, setNewTitularesAdicionalesIds] = useState<string[]>([]);

  // Modal State for Edit Property
  const [inmuebleToEdit, setInmuebleToEdit] = useState<Inmueble | null>(null);
  const [editTab, setEditTab] = useState<'general' | 'fiscal' | 'titulares'>('general');
  const [editDireccion, setEditDireccion] = useState('');
  const [editCiudad, setEditCiudad] = useState('');
  const [editPrecio, setEditPrecio] = useState<number>(850);
  const [editFianza, setEditFianza] = useState<number>(1);
  const [editHabitaciones, setEditHabitaciones] = useState<number>(2);
  const [editBanos, setEditBanos] = useState<number>(1);
  const [editSuperficie, setEditSuperficie] = useState<number>(75);
  const [editEstado, setEditEstado] = useState<'disponible' | 'alquilado'>('disponible');
  const [editDescripcion, setEditDescripcion] = useState('');
  const [editImagenUrl, setEditImagenUrl] = useState('');

  // Edit Fiscal & Owner Linking Fields
  const [editSelectedPropId, setEditSelectedPropId] = useState<string>('');
  const [editSelectedCuentaId, setEditSelectedCuentaId] = useState<string>('');
  const [editReferenciaCatastral, setEditReferenciaCatastral] = useState('');
  // FASE 3.5.1 — detalle catastral
  const [editCatastro, setEditCatastro] = useState<Partial<DatosCatastrales>>({});
  const [catastroConsultando, setCatastroConsultando] = useState(false);
  const [catastroAviso, setCatastroAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);
  const [editCodigoPostal, setEditCodigoPostal] = useState('');
  const [editIbanCobro, setEditIbanCobro] = useState('');
  const [editCertificadoEnergetico, setEditCertificadoEnergetico] = useState('');
  const [editNumeroRegistroPropiedad, setEditNumeroRegistroPropiedad] = useState('');
  // Datos patrimoniales y base de amortización IRPF
  const [editValorAdquisicion, setEditValorAdquisicion] = useState('');
  const [editGastosCompra, setEditGastosCompra] = useState('');
  const [editPorcentajeSuelo, setEditPorcentajeSuelo] = useState('');
  const [editValoracionEstimada, setEditValoracionEstimada] = useState('');
  const [editFechaAdquisicion, setEditFechaAdquisicion] = useState('');
  // Búsqueda LOCAL de titulares en la edición (igual que en el alta).
  const [editBusquedaTitular, setEditBusquedaTitular] = useState('');
  // El modelo binario («segundo propietario» tecleado) ya NO se edita aquí: sus
  // datos guardados se conservan tal cual y se muestran como información heredada.
  const legadoEdicion = useMemo(
    () => analizarLegadoTitularidad(inmuebleToEdit, { titulares: propietarios }),
    [inmuebleToEdit, propietarios],
  );

  // New property physical identity & contract state
  const [newIdPersonalizado, setNewIdPersonalizado] = useState('');
  const [newModalidadAlquiler, setNewModalidadAlquiler] = useState<'completo' | 'habitaciones'>('completo');
  const [editModalidadAlquiler, setEditModalidadAlquiler] = useState<'completo' | 'habitaciones'>('completo');
  const [showFormalizarNuevoContratoModal, setShowFormalizarNuevoContratoModal] = useState(false);
  const [selectedCandidatoParaContrato, setSelectedCandidatoParaContrato] = useState<string>('');
  const [isFinalizandoContrato, setIsFinalizandoContrato] = useState(false);

  // Copied state
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          setNewImagenPreview(result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const selectedInmueble = inmuebles.find((i) => i.id === selectedInmuebleId);

  const interestedCandidates = selectedInmuebleId
    ? candidatos.filter((c) => c.inmuebleId === selectedInmuebleId)
    : [];

  const propertyContracts = useMemo(() => {
    if (!selectedInmuebleId || !contratos) return [];
    return contratos.filter((c) => c.inmuebleId === selectedInmuebleId);
  }, [selectedInmuebleId, contratos]);

  const activeContract = useMemo(() => {
    return propertyContracts.find((c) => c.estado === 'FORMALIZADO_ACTIVO' || c.esVigente);
  }, [propertyContracts]);

  const historicalContracts = useMemo(() => {
    return propertyContracts
      .filter((c) => c.id !== activeContract?.id)
      .sort((a, b) => new Date(b.fechaInicioContrato || b.fechaCreacion).getTime() - new Date(a.fechaInicioContrato || a.fechaCreacion).getTime());
  }, [propertyContracts, activeContract]);

  // Gestión de Cobros de Alquiler vinculada permanentemente al inmuebleId
  const propertyCobros = useMemo(() => {
    if (!selectedInmuebleId || !contratos) return [];
    return obtenerCobrosInmueble(selectedInmuebleId, contratos);
  }, [selectedInmuebleId, contratos]);

  const propertyCobrosMetrics = useMemo(() => {
    return calcularResumenCobros(propertyCobros);
  }, [propertyCobros]);

  // Modal para registrar cobro rápido desde la ficha del inmueble
  const [cobroToPay, setCobroToPay] = useState<CobroPeriodo | null>(null);
  const [modalGestionContrato, setModalGestionContrato] = useState<{
    modo: ModoGestionContrato;
    contrato?: ContratoFormalizacion;
    inmuebleId?: string;
  } | null>(null);

  // UX-6 §11: semántica de diálogo, foco dentro y Escape en los cuatro diálogos de la
  // sección (edición, alta, formalizar contrato y registrar cobro).
  const dialogoEdicion = useDialogoAccesible(
    { abierto: Boolean(inmuebleToEdit), onCerrar: () => setInmuebleToEdit(null) },
    'Editar inmueble y apartado fiscal'
  );
  const dialogoAlta = useDialogoAccesible(
    { abierto: showAddModal, onCerrar: () => setShowAddModal(false) },
    'Añadir nuevo inmueble y apartado fiscal'
  );
  const dialogoFormalizar = useDialogoAccesible(
    { abierto: showFormalizarNuevoContratoModal, onCerrar: () => setShowFormalizarNuevoContratoModal(false) },
    'Formalizar nuevo contrato'
  );
  const dialogoCobro = useDialogoAccesible(
    { abierto: Boolean(cobroToPay), onCerrar: () => setCobroToPay(null) },
    'Registrar cobro'
  );

  const [payImporte, setPayImporte] = useState<number>(0);
  const [payFecha, setPayFecha] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payMetodo, setPayMetodo] = useState<'transferencia' | 'domiciliacion' | 'bizum' | 'efectivo' | 'otro'>('transferencia');
  const [payEstado, setPayEstado] = useState<EstadoCobroAlquiler>('RECIBIDO');
  const [payObservaciones, setPayObservaciones] = useState<string>('');
  const [payReferencia, setPayReferencia] = useState<string>('');
  const [payFile, setPayFile] = useState<File | null>(null);
  const [isSubmittingPay, setIsSubmittingPay] = useState<boolean>(false);

  const handleOpenPayModal = (cobro: CobroPeriodo) => {
    setCobroToPay(cobro);
    setPayImporte(cobro.importeRecibido > 0 ? cobro.importeRecibido : cobro.importePrevisto);
    setPayFecha(cobro.fechaPago || new Date().toISOString().split('T')[0]);
    setPayMetodo(cobro.metodoPago || 'transferencia');
    setPayEstado(cobro.importeRecibido > 0 ? cobro.estado : 'RECIBIDO');
    setPayObservaciones(cobro.observaciones || '');
    setPayReferencia(cobro.referenciaBancaria || '');
    setPayFile(null);
  };

  const handleSavePropertyCobro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cobroToPay || !onSaveContrato) return;
    const contrato = contratos.find((c) => c.id === cobroToPay.contratoId);
    if (!contrato) return;

    setIsSubmittingPay(true);
    try {
      let justData = cobroToPay.justificante;
      if (payFile) {
        justData = {
          id: `just_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          nombreArchivo: payFile.name,
          tipoMime: payFile.type,
          tamanoBytes: payFile.size,
          fechaSubida: new Date().toISOString(),
          subidoPor: currentUser?.nombre || currentUser?.email || 'Administrador',
          storagePath: `cobros/${cobroToPay.id}/${payFile.name}`,
          url: URL.createObjectURL(payFile),
        };
      }

      const updated = registrarPagoPeriodo(
        contrato,
        cobroToPay.id,
        {
          importeRecibido: Number(payImporte),
          fechaPago: payFecha,
          metodoPago: payMetodo,
          estado: payEstado,
          observaciones: payObservaciones,
          referenciaBancaria: payReferencia,
          justificante: justData,
        },
        currentUser
      );

      await onSaveContrato(updated);
      setCobroToPay(null);
    } catch (err) {
      console.error('Error al registrar cobro:', err);
      avisarOperacion({ tipo: 'error', mensaje: 'Error al registrar el cobro.' });
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const linkedPropietarioPrincipal = useMemo(() => {
    if (!selectedInmueble) return null;
    const propId =
      selectedInmueble.datosFiscales?.propietarioPrincipal?.propietarioId ||
      selectedInmueble.titularesIds?.[0] ||
      selectedInmueble.propietarioId ||
      selectedInmueble.propietarioPrincipalId;
    if (propId) {
      const found = propietarios.find((p) => p.id === propId);
      if (found) return found;
    }
    const propNif = selectedInmueble.datosFiscales?.propietarioPrincipal?.nifDni;
    if (propNif) {
      const found = propietarios.find((p) => p.nifCif.toLowerCase() === propNif.toLowerCase());
      if (found) return found;
    }
    return null;
  }, [selectedInmueble, propietarios]);

  const etiquetaTitularesDe = (inm: Inmueble): string => {
    const df = inm.datosFiscales;
    const p1 = df?.propietarioPrincipal?.nombre;
    const p2 = df?.tieneSegundoPropietario ? df?.segundoPropietario?.nombre : undefined;
    if (p1 && p2) return `${p1} · ${p2}`;
    if (p1) return p1;
    if (inm.titularesIds && inm.titularesIds.length > 0) {
      const nombres = inm.titularesIds
        .map((id) => propietarios.find((p) => p.id === id)?.nombre)
        .filter((n): n is string => Boolean(n));
      if (nombres.length > 0) return nombres.join(' · ');
    }
    const fallbackId = inm.propietarioId || inm.propietarioPrincipalId;
    return (fallbackId && propietarios.find((p) => p.id === fallbackId)?.nombre) || '';
  };

  const etiquetaInquilinosDe = (inm: Inmueble, contrato?: ContratoFormalizacion): string => {
    if (contrato?.candidatoNombre && contrato?.cotitularNombre) {
      return `${contrato.candidatoNombre} y ${contrato.cotitularNombre}`;
    }
    if (contrato?.candidatoNombre) return contrato.candidatoNombre;
    return inm.inquilinoActualNombre || 'Arrendatario formalizado';
  };

  /** Inmuebles conservados en el histórico (vendidos o dados de baja). */
  const inmueblesHistoricos = useMemo(() => inmueblesDadosDeBaja(inmuebles), [inmuebles]);

  /**
   * Autorización para ofrecer la baja: exige autorización de escritura (la que
   * las Rules revalidan en el `update`) y que el inmueble siga operativo.
   */
  const puedeOfrecerBaja = (inm: Inmueble): boolean =>
    Boolean(onBajaInmueble) && !inmuebleDadoDeBaja(inm) && (puedeDarDeBaja ? puedeDarDeBaja(inm) : true);

  /**
   * Titularidades del inmueble: los mismos espejos de las Rules que usa la baja.
   * Si el host no los aporta, se derivan del usuario en sesión (administración y
   * titularidad propia). Nunca se ofrece una acción sin alcance.
   */
  const esAdminTitularidades =
    currentUser?.tipoPerfil === 'ADMINISTRADOR' ||
    (currentUser?.email || '').trim().toLowerCase() === 'sarqsan2@gmail.com';
  const puedoLeerTitularidadesDe = (inm: Inmueble): boolean =>
    puedeLeerTitularidades
      ? puedeLeerTitularidades(inm)
      : esAdminTitularidades ||
        Boolean(
          currentUser?.propietarioId &&
            (inm.propietarioId === currentUser.propietarioId ||
              inm.propietarioPrincipalId === currentUser.propietarioId ||
              (inm.titularesIds || []).includes(currentUser.propietarioId)),
        );
  const puedoEscribirTitularidadesDe = (inm: Inmueble): boolean =>
    puedeEscribirTitularidades
      ? puedeEscribirTitularidades(inm)
      : esAdminTitularidades ||
        Boolean(
          currentUser?.propietarioId &&
            (inm.propietarioId === currentUser.propietarioId ||
              inm.propietarioPrincipalId === currentUser.propietarioId),
        );
  const actorTitularidades = useMemo(
    () => ({ id: currentUser?.id, nombre: currentUser?.nombre }),
    [currentUser?.id, currentUser?.nombre],
  );

  const carteraOperativa = useMemo(() => inmueblesOperativos(inmuebles), [inmuebles]);
  const carteraVisible = mostrarHistorico ? inmueblesHistoricos : carteraOperativa;
  const filteredInmuebles = carteraVisible.filter((inm) => {
    const matchesSearch =
      inm.direccion.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inm.ciudad.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (inm.referenciaCatastral && inm.referenciaCatastral.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (inm.datosFiscales?.propietarioPrincipal?.nombre && inm.datosFiscales.propietarioPrincipal.nombre.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesState = filterState === 'todos' || inm.estado === filterState;
    return matchesSearch && matchesState;
  });

  const abrirAltaGeneral = () => {
    setNewTab('general');
    // La elección de titulares adicionales nunca se arrastra de un alta a la siguiente.
    setNewTitularesAdicionalesIds([]);
    setNewBusquedaTitular('');
    if (altaAplicoContexto.current) {
      setNewSelectedPropId('');
      setNewSelectedCuentaId('');
      setNewIbanCobro('');
      altaAplicoContexto.current = false;
    }
    // AUDITORÍA UX PROPIETARIO (2026-09-29 · FASE 11): cuando quien abre el alta
    // es un PROPIETARIO, su titular queda preseleccionado. Sin esto el alta salía
    // con «Asignación manual» y el envío terminaba en denegación de Rules
    // (`allow create` exige el propietarioId propio). El usuario puede cambiar la
    // selección; el validador del envío vuelve a exigir coherencia con su cuenta.
    const titularId =
      currentUser?.tipoPerfil === 'PROPIETARIO' ? currentUser.propietarioId ?? null : null;
    if (titularId && propietarios.some((p) => p.id === titularId)) {
      handleSelectNewPropietario(titularId);
    }
    setShowAddModal(true);
  };

  const handleSelectNewPropietario = (propId: string) => {
    setNewSelectedPropId(propId);
    setNewTitularesAdicionalesIds((previos) => previos.filter((id) => id !== propId));
    if (!propId) {
      setNewSelectedCuentaId('');
      return;
    }
    const prop = propietarios.find((p) => p.id === propId);
    if (prop) {
      // Los datos fiscales del titular NO se copian a mano: se leen de su ficha
      // (`fiscalDesdePropietario`) en el momento de guardar el inmueble.
      const principalAcc = prop.cuentasBancarias.find((c) => c.esPrincipal) || prop.cuentasBancarias[0];
      if (principalAcc) {
        setNewSelectedCuentaId(principalAcc.id);
        setNewIbanCobro(principalAcc.iban);
      } else {
        setNewSelectedCuentaId('');
      }
    }
  };

  useEffect(() => {
    if (!propietarioContextoAltaId) return;
    if (!propietarios.some((p) => p.id === propietarioContextoAltaId)) return;
    setNewTab('fiscal');
    setNewTitularesAdicionalesIds([]);
    handleSelectNewPropietario(propietarioContextoAltaId);
    altaAplicoContexto.current = true;
    setShowAddModal(true);
    onContextoAltaConsumido?.();
    // Solo el id de contexto y la lista: la función de selección se reutiliza tal cual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propietarioContextoAltaId, propietarios]);

  const handleSelectNewCuenta = (cuentaId: string) => {
    setNewSelectedCuentaId(cuentaId);
    if (cuentaId === 'custom' || !cuentaId) return;
    const prop = propietarios.find((p) => p.id === newSelectedPropId);
    const acc = prop?.cuentasBancarias.find((c) => c.id === cuentaId);
    if (acc) {
      setNewIbanCobro(acc.iban);
    }
  };

  /** Marca/desmarca a un titular EXISTENTE como titular adicional del inmueble. */
  const toggleTitularAdicional = (propId: string) => {
    setNewTitularesAdicionalesIds((previos) =>
      previos.includes(propId) ? previos.filter((id) => id !== propId) : [...previos, propId],
    );
  };

  // Reglas reales del formulario de alta de inmueble (UX-4 §8/§11).
  const CAMPOS_ALTA = {
    direccion: { etiqueta: 'Dirección del Inmueble', obligatorio: true },
    ciudad: { etiqueta: 'Ciudad', obligatorio: true },
    precioAlquiler: { etiqueta: 'Precio Alquiler (€/mes)', obligatorio: true, importe: true },
  } as const;

  const handleCreateInmuebleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErroresTitularidad([]);
    const validos = validarFormulario(
      {
        direccion: newDireccion,
        ciudad: newCiudad,
        precioAlquiler: String(newPrecio ?? ''),
      },
      CAMPOS_ALTA
    );
    if (hayErrores(validos) || !onAddInmueble) {
      // Antes: `if (!newDireccion || !newCiudad || !onAddInmueble) return;` → el botón
      // Guardar no respondía y el usuario no sabía qué faltaba.
      setErroresAlta(
        onAddInmueble ? validos : { ...validos, general: 'No se ha podido guardar el inmueble.' }
      );
      return;
    }

    const hasCustomImage = !!(newImagenPreview || newImagenUrl.trim());
    const finalImageUrl =
      newImagenPreview ||
      newImagenUrl.trim() ||
      'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&auto=format&fit=crop&q=80';

    // TITULARES: el alta trabaja EXCLUSIVAMENTE con fichas que YA EXISTEN. Aquí no
    // se teclea ningún dato de titular ni se crea a nadie: si falta, se crea
    // antes en Propietarios/Titulares y después se asigna a este inmueble.
    const titularPrincipal = newSelectedPropId
      ? propietarios.find((p) => p.id === newSelectedPropId)
      : undefined;
    if (newSelectedPropId && !titularPrincipal) {
      // El id no corresponde a ninguna ficha visible: nunca se inventa un titular.
      setErroresTitularidad([
        newTitularesAdicionalesIds.length > 0
          ? 'Selecciona primero el titular principal antes de añadir otros titulares.'
          : MENSAJE_TITULAR_NO_EXISTE_SECCION,
      ]);
      setNewTab('fiscal');
      return;
    }
    // Instantánea fiscal DERIVADA de la ficha (nunca tecleada en el inmueble): los
    // datos fiscales pertenecen al titular y su fuente de verdad es su ficha. Sin
    // ficha seleccionada se conserva el camino heredado (inmueble sin titular
    // asignado todavía), exactamente igual que antes de esta intervención.
    const propPrincipal: PropietarioFiscal = titularPrincipal
      ? fiscalDesdePropietario(titularPrincipal)
      : { nombre: 'Propietario / Arrendador', nifDni: '', direccion: newDireccion };
    const titulares = resolverTitularesAlta({
      principalId: newSelectedPropId,
      adicionalesIds: newTitularesAdicionalesIds,
      existentes: propietarios,
    });
    const idsAdicionales = (titulares?.titularesIds ?? []).slice(1);
    // Campos heredados (modelo binario que aún leen contratos e informes): el
    // «segundo» es el primer titular adicional, derivado de la ENTIDAD existente.
    const primerAdicional = idsAdicionales.length
      ? propietarios.find((p) => p.id === idsAdicionales[0])
      : undefined;
    const segundoProp: PropietarioFiscal | undefined = primerAdicional
      ? fiscalDesdePropietario(primerAdicional)
      : undefined;

    const datosFiscales: DatosFiscalesInmueble = {
      referenciaCatastral: newReferenciaCatastral.trim() || undefined,
      codigoPostal: newCodigoPostal.trim() || undefined,
      ibanCobro: newIbanCobro.trim() || undefined,
      certificadoEnergetico: newCertificadoEnergetico.trim() || undefined,
      numeroRegistroPropiedad: newNumeroRegistroPropiedad.trim() || undefined,
      propietarioPrincipal: propPrincipal,
      tieneSegundoPropietario: Boolean(segundoProp),
      segundoPropietario: segundoProp,
    };

    const finalInmuebleId = newIdPersonalizado.trim() || `inm-${Date.now()}`;
    const created: Inmueble = {
      id: finalInmuebleId,
      direccion: newDireccion,
      ciudad: newCiudad,
      precio: newPrecio,
      fianzaMeses: newFianza,
      habitaciones: newHabitaciones,
      banos: newBanos,
      superficie: newSuperficie,
      estado: newEstado,
      modalidadAlquiler: newModalidadAlquiler,
      descripcion: newDescripcion.trim() || undefined,
      candidatosCount: 0,
      imagenUrl: finalImageUrl,
      imagenIa: !hasCustomImage,
      referenciaCatastral: newReferenciaCatastral.trim() || undefined,
      codigoPostal: newCodigoPostal.trim() || undefined,
      propietarioId: newSelectedPropId || undefined,
      propietarioPrincipalId: newSelectedPropId || undefined,
      propietarioSecundarioId: primerAdicional?.id,
      cuentaBancariaCobroId: newSelectedCuentaId && newSelectedCuentaId !== 'custom' ? newSelectedCuentaId : undefined,
      ibanCobro: newIbanCobro.trim() || undefined,
      datosFiscales,
    };

    // D2 (§6): el secundario, si se informa, debe ser distinto del principal
    // y del titular económico. Se valida en el editor (no en Rules) porque,
    // sin auditoría histórica de datos reales, una prohibición en Rules
    // bloquearía cualquier edición de fichas legacy incoherentes.
    const erroresTitularidadAlta = validarCoherenciaTitularidad({
      propietarioId: created.propietarioId,
      propietarioPrincipalId: created.propietarioPrincipalId,
      propietarioSecundarioId: created.propietarioSecundarioId,
    });
    if (erroresTitularidadAlta.length > 0) {
      setErroresTitularidad(erroresTitularidadAlta);
      setNewTab('fiscal');
      return;
    }

    // AUDITORÍA UX PROPIETARIO (2026-09-29 · FASE 11): espejo EN CLIENTE de la
    // regla `allow create` (que exige el propietarioId propio). Mejor fallar con
    // una explicación clara aquí que con un permission-denied tras el alta
    // optimista. No amplía ningún permiso: reproduce exactamente lo que Rules
    // exige ya en el servidor.
    if (
      currentUser?.tipoPerfil === 'PROPIETARIO' &&
      currentUser.propietarioId &&
      created.propietarioId !== currentUser.propietarioId
    ) {
      setErroresTitularidad([
        'El inmueble debe quedar vinculado a tu titularidad económica (tu ficha de propietario). ' +
          'Selecciónala en el desplegable «Titular económico» de esta pestaña antes de guardar.',
      ]);
      setNewTab('fiscal');
      return;
    }

    void ejecutarOperacion({
      accion: () => onAddInmueble(created, titulares),
      mensajeExito: 'Inmueble guardado correctamente.',
      mensajeError: 'No se ha podido guardar el inmueble.',
      origenesDatos: ['inmuebles'],
    });
    setShowAddModal(false);
    setNewIdPersonalizado('');
    setNewModalidadAlquiler('completo');
    setNewTab('general');
    setNewDireccion('');
    setNewCiudad('');
    setNewDescripcion('');
    setNewImagenUrl('');
    setNewImagenPreview(null);
    setNewSelectedPropId('');
    setNewSelectedCuentaId('');
    setNewTitularesAdicionalesIds([]);
    setNewReferenciaCatastral('');
    setNewCodigoPostal('');
    setNewIbanCobro('');
    setNewCertificadoEnergetico('');
    setNewNumeroRegistroPropiedad('');
    setNewBusquedaTitular('');
  };

  const handleSelectEditPropietario = (propId: string) => {
    setEditSelectedPropId(propId);
    if (!propId) {
      setEditSelectedCuentaId('');
      return;
    }
    // Los datos fiscales del titular se LEEN de su ficha al guardar
    // (`fiscalDesdePropietario`); aquí sólo se resuelve su cuenta bancaria.
    const prop = propietarios.find((p) => p.id === propId);
    if (prop) {
      const principalAcc = prop.cuentasBancarias.find((c) => c.esPrincipal) || prop.cuentasBancarias[0];
      if (principalAcc) {
        setEditSelectedCuentaId(principalAcc.id);
        setEditIbanCobro(principalAcc.iban);
      } else {
        setEditSelectedCuentaId('');
      }
    }
  };

  const handleSelectEditCuenta = (cuentaId: string) => {
    setEditSelectedCuentaId(cuentaId);
    if (cuentaId === 'custom' || !cuentaId) return;
    const prop = propietarios.find((p) => p.id === editSelectedPropId);
    const acc = prop?.cuentasBancarias.find((c) => c.id === cuentaId);
    if (acc) {
      setEditIbanCobro(acc.iban);
    }
  };


  const handleOpenEditModal = (inm: Inmueble, defaultTab: 'general' | 'fiscal' | 'titulares' = 'general') => {
    setInmuebleToEdit(inm);
    setEditTab(defaultTab);
    setEditDireccion(inm.direccion);
    setEditCiudad(inm.ciudad);
    setEditPrecio(inm.precio);
    setEditFianza(inm.fianzaMeses || 1);
    setEditHabitaciones(inm.habitaciones);
    setEditBanos(inm.banos);
    setEditSuperficie(inm.superficie);
    setEditEstado(inm.estado);
    setEditModalidadAlquiler(inm.modalidadAlquiler || 'completo');
    setEditDescripcion(inm.descripcion || '');
    setEditImagenUrl(inm.imagenUrl || '');

    const df = inm.datosFiscales;
    setEditReferenciaCatastral(inm.referenciaCatastral || df?.referenciaCatastral || '');
    setEditCatastro(
      inm.datosCatastrales
        ? { ...inm.datosCatastrales }
        : { referenciaCatastral: inm.referenciaCatastral || df?.referenciaCatastral || undefined }
    );
    setCatastroAviso(null);
    setEditCodigoPostal(inm.codigoPostal || df?.codigoPostal || '');
    const currentIban = df?.ibanCobro || inm.ibanCobro || '';
    setEditIbanCobro(currentIban);
    setEditCertificadoEnergetico(df?.certificadoEnergetico || '');
    setEditNumeroRegistroPropiedad(df?.numeroRegistroPropiedad || '');
    setEditValorAdquisicion(inm.valorAdquisicion !== undefined ? String(inm.valorAdquisicion) : '');
    setEditGastosCompra(inm.gastosCompra !== undefined ? String(inm.gastosCompra) : '');
    setEditPorcentajeSuelo(inm.porcentajeSuelo !== undefined ? String(inm.porcentajeSuelo) : '');
    setEditValoracionEstimada(inm.valoracionEstimada !== undefined ? String(inm.valoracionEstimada) : '');
    setEditFechaAdquisicion(inm.fechaAdquisicion || '');

    // Misma prioridad que los motores. propietarioId gana para que abrir y
    // guardar no sustituya el titular operativo por otra referencia desalineada.
    // No se llama al selector: el snapshot fiscal escrito a mano se conserva.
    const prop1Id =
      inm.propietarioId ||
      inm.propietarioPrincipalId ||
      df?.propietarioPrincipal?.propietarioId ||
      propietarios.find((p) => df?.propietarioPrincipal?.nifDni && p.nifCif.toLowerCase() === df.propietarioPrincipal.nifDni.toLowerCase())?.id ||
      '';
    setEditSelectedPropId(prop1Id);

    // Resolve account ID
    if (prop1Id) {
      const prop1 = propietarios.find((p) => p.id === prop1Id);
      const accMatch = prop1?.cuentasBancarias.find((c) => c.iban.replace(/\s+/g, '') === currentIban.replace(/\s+/g, ''));
      setEditSelectedCuentaId(accMatch ? accMatch.id : (inm.cuentaBancariaCobroId || (currentIban ? 'custom' : '')));
    } else {
      setEditSelectedCuentaId(inm.cuentaBancariaCobroId || (currentIban ? 'custom' : ''));
    }

    // Los datos fiscales manuales del modelo anterior NO se cargan en campos
    // editables: se muestran como información heredada y se conservan sin tocar.
    setEditBusquedaTitular('');
  };

  // FASE 3.5.1 — valida/localiza la referencia en el Catastro (servicio público OVC)
  const handleConsultarCatastro = async () => {
    const ref = editReferenciaCatastral.trim();
    if (ref.replace(/[^a-zA-Z0-9]/g, '').length < 14) {
      setCatastroAviso({ tipo: 'err', texto: 'Introduce una referencia catastral válida (14-20 caracteres).' });
      return;
    }
    setCatastroConsultando(true);
    setCatastroAviso(null);
    try {
      const resp = await fetch('/api/catastro/consultar', {
        method: 'POST',
        headers: await cabecerasIA(),
        body: JSON.stringify({ referenciaCatastral: ref }),
      });
      const j = await resp.json();
      if (j.ok) {
        const refNormalizada = j.referenciaCatastral || ref;
        setEditCatastro((prev) => ({ ...prev, ...j, referenciaCatastral: refNormalizada }));
        setEditReferenciaCatastral(refNormalizada);
        setCatastroAviso({
          tipo: 'ok',
          texto: `Referencia localizada${j.direccionCatastral ? `: ${j.direccionCatastral}` : ''}. El año de construcción, la superficie y el valor catastral se completan desde el IBI o la Sede Electrónica.`,
        });
      } else {
        setCatastroAviso({ tipo: 'err', texto: j.error || 'No se pudo localizar la referencia; puedes completar los datos manualmente.' });
      }
    } catch {
      setCatastroAviso({ tipo: 'err', texto: 'Servicio del Catastro no disponible ahora; puedes completar los datos manualmente.' });
    } finally {
      setCatastroConsultando(false);
    }
  };

  const handleSaveEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErroresTitularidad([]);
    const validos = validarFormulario(
      { direccion: editDireccion, ciudad: editCiudad },
      {
        direccion: { etiqueta: 'Dirección del Inmueble', obligatorio: true },
        ciudad: { etiqueta: 'Ciudad', obligatorio: true },
      }
    );
    if (hayErrores(validos) || !inmuebleToEdit || !onUpdateInmueble) {
      setErroresEdicion(
        !inmuebleToEdit || !onUpdateInmueble
          ? { ...validos, general: 'No se han podido guardar los cambios.' }
          : validos
      );
      return;
    }

    // TITULARES: el inmueble sólo se relaciona con FICHAS EXISTENTES. Si hay una
    // ficha seleccionada, su instantánea fiscal se LEE de ella; si no la hay (ficha
    // heredada de un inmueble antiguo), los datos guardados se conservan intactos.
    const titularPrincipalEdit = propietarios.find((p) => p.id === editSelectedPropId);
    const propPrincipal: PropietarioFiscal = titularPrincipalEdit
      ? fiscalDesdePropietario(titularPrincipalEdit)
      : (inmuebleToEdit.datosFiscales?.propietarioPrincipal || {
          nombre: 'Propietario / Arrendador',
          nifDni: '',
          direccion: editDireccion,
        });

    // El modelo binario NO se reescribe desde el formulario: el segundo propietario
    // guardado (si lo hay) se conserva exactamente igual. La relación de titulares
    // se gestiona en el apartado «Titulares del inmueble» (N titulares).
    const segundoProp: PropietarioFiscal | undefined = inmuebleToEdit.datosFiscales?.segundoPropietario;

    const datosFiscales: DatosFiscalesInmueble = {
      referenciaCatastral: editReferenciaCatastral.trim() || undefined,
      codigoPostal: editCodigoPostal.trim() || undefined,
      ibanCobro: editIbanCobro.trim() || undefined,
      certificadoEnergetico: editCertificadoEnergetico.trim() || undefined,
      numeroRegistroPropiedad: editNumeroRegistroPropiedad.trim() || undefined,
      propietarioPrincipal: propPrincipal,
      tieneSegundoPropietario: Boolean(segundoProp) || Boolean(inmuebleToEdit.datosFiscales?.tieneSegundoPropietario),
      segundoPropietario: segundoProp,
    };

    const refCatEdit = editReferenciaCatastral.trim();
    const numPos = (v: unknown): number | undefined => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? n : undefined;
    };
    const datosCatastrales: DatosCatastrales | undefined = refCatEdit
      ? {
          ...(editCatastro as DatosCatastrales),
          referenciaCatastral: refCatEdit,
          superficieCatastralConstruida: numPos(editCatastro.superficieCatastralConstruida),
          anioConstruccion: numPos(editCatastro.anioConstruccion),
          valorCatastral: numPos(editCatastro.valorCatastral),
          planta: editCatastro.planta ? String(editCatastro.planta).trim() || undefined : undefined,
        }
      : undefined;

    const updated: Inmueble = {
      ...inmuebleToEdit,
      direccion: editDireccion,
      ciudad: editCiudad,
      precio: editPrecio,
      fianzaMeses: editFianza,
      habitaciones: editHabitaciones,
      banos: editBanos,
      superficie: editSuperficie,
      estado: editEstado,
      modalidadAlquiler: editModalidadAlquiler,
      descripcion: editDescripcion.trim() || undefined,
      imagenUrl: editImagenUrl.trim() || inmuebleToEdit.imagenUrl,
      referenciaCatastral: editReferenciaCatastral.trim() || undefined,
      datosCatastrales,
      codigoPostal: editCodigoPostal.trim() || undefined,
      propietarioId: editSelectedPropId || undefined,
      propietarioPrincipalId: editSelectedPropId || undefined,
      // Conservado tal cual: el modelo binario no se edita desde el inmueble.
      propietarioSecundarioId: inmuebleToEdit.propietarioSecundarioId,
      cuentaBancariaCobroId: editSelectedCuentaId && editSelectedCuentaId !== 'custom' ? editSelectedCuentaId : undefined,
      ibanCobro: editIbanCobro.trim() || undefined,
      datosFiscales,
      valorAdquisicion: editValorAdquisicion.trim() !== '' ? Number(editValorAdquisicion.replace(',', '.')) : undefined,
      gastosCompra: editGastosCompra.trim() !== '' ? Number(editGastosCompra.replace(',', '.')) : undefined,
      porcentajeSuelo: editPorcentajeSuelo.trim() !== '' ? Math.min(100, Math.max(0, Number(editPorcentajeSuelo.replace(',', '.')))) : undefined,
      valoracionEstimada: editValoracionEstimada.trim() !== '' ? Number(editValoracionEstimada.replace(',', '.')) : undefined,
      fechaAdquisicion: editFechaAdquisicion.trim() || undefined,
    };

    // D2 (§6): misma coherencia estructural que en el alta.
    const erroresTitularidadEdit = validarCoherenciaTitularidad({
      propietarioId: updated.propietarioId,
      propietarioPrincipalId: updated.propietarioPrincipalId,
      propietarioSecundarioId: updated.propietarioSecundarioId,
    });
    if (erroresTitularidadEdit.length > 0) {
      setErroresTitularidad(erroresTitularidadEdit);
      setEditTab('fiscal');
      return;
    }

    void ejecutarOperacion({
      accion: () => onUpdateInmueble(updated),
      mensajeExito: 'Cambios guardados correctamente.',
      mensajeError: 'No se han podido guardar los cambios.',
      origenesDatos: ['inmuebles'],
    });
    setInmuebleToEdit(null);
  };

  const df = selectedInmueble?.datosFiscales;
  const tieneDatosFiscales = selectedInmueble
    ? !!(
        selectedInmueble.referenciaCatastral ||
        df?.referenciaCatastral ||
        df?.ibanCobro ||
        df?.propietarioPrincipal?.nifDni
      )
    : false;

  return (
    <div className="space-y-6">
      {selectedInmueble && inmuebleDadoDeBaja(selectedInmueble) && !mostrarHistorico ? (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-6 space-y-3">
          <h2 className="font-bold">Inmueble histórico / dado de baja</h2>
          <p>{selectedInmueble.direccion}. Sus datos se conservan en el histórico.</p>
          <button onClick={() => setMostrarHistorico(true)}>Consultar ficha histórica</button>
          <button onClick={() => seleccionarInmueble(null)}>Volver a la cartera operativa</button>
        </div>
      ) : selectedInmueble ? (
        <div className="space-y-6">
          {/* Top Back Navigation */}
          <button
            onClick={() => seleccionarInmueble(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs hover:bg-slate-50 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al listado de inmuebles</span>
          </button>

        {/* Selected Property Header Detail */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs space-y-5">
          {/* Ciclo patrimonial: el inmueble vendido/dado de baja se conserva en el histórico */}
          {avisoCicloPatrimonial(selectedInmueble) && (
            <div
              className={`rounded-xl border border-slate-200 p-3 text-xs font-semibold flex items-start gap-2 ${claseCicloPatrimonial(selectedInmueble)}`}
            >
              <Archive className="w-4 h-4 shrink-0" />
              <span>{avisoCicloPatrimonial(selectedInmueble)}</span>
            </div>
          )}

          {/* Property Image Banner */}
          <div className="relative h-48 sm:h-64 w-full bg-slate-100 rounded-xl overflow-hidden border border-slate-200/80 group">
            <img
              src={getInmuebleCoverUrl(selectedInmueble)}
              alt={selectedInmueble.direccion}
              className="w-full h-full object-cover"
            />
            {selectedInmueble.imagenIa && (
              <div className="absolute top-3 left-3">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-900/85 text-amber-300 backdrop-blur-xs flex items-center gap-1.5 border border-amber-400/40 shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Fotografía generada con IA</span>
                </span>
              </div>
            )}

            <button
              onClick={() => setGestionImagenesInmueble(selectedInmueble)}
              className="absolute bottom-3 right-3 px-3 py-2 bg-slate-900/85 hover:bg-slate-900 text-white rounded-xl text-xs font-bold backdrop-blur-xs border border-white/20 shadow-md transition-all flex items-center gap-2"
              title="Gestionar fotos de la propiedad"
            >
              <Camera className="w-4 h-4 text-blue-400" />
              <span>Gestionar imágenes ({selectedInmueble.images?.length || 0})</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    selectedInmueble.estado === 'disponible'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-purple-100 text-purple-800 border border-purple-200'
                  }`}
                >
                  {selectedInmueble.estado === 'disponible' ? 'Disponible' : 'Alquilado'}
                </span>
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 bg-slate-100 text-slate-800 rounded-lg border border-slate-200 flex items-center gap-1.5 shadow-2xs">
                  <span>ID Físico: {selectedInmueble.id}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(selectedInmueble.id, 'inmId')}
                    className="p-0.5 hover:text-blue-600 rounded text-slate-400 hover:bg-slate-200 transition-colors"
                    title="Copiar ID permanente del inmueble"
                  >
                    {copiedField === 'inmId' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 bg-blue-50 text-blue-700 rounded-lg border border-blue-200">
                  {selectedInmueble.modalidadAlquiler === 'habitaciones' ? 'Alquiler por Habitaciones' : 'Alquiler Completo'}
                </span>
                <span className="text-xs text-slate-500">• {selectedInmueble.ciudad}</span>
                {selectedInmueble.codigoPostal && (
                  <span className="text-xs text-slate-500 font-mono">({selectedInmueble.codigoPostal})</span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{selectedInmueble.direccion}</h2>

              {/* Linked Owner & Current Tenant summary bar */}
              <div className="mt-2 flex items-center gap-2 flex-wrap text-xs text-slate-600">
                <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                  <Landmark className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="font-medium text-slate-700">
                    Propietario:{' '}
                    <strong className="text-slate-900">
                      {etiquetaTitularesDe(selectedInmueble) || linkedPropietarioPrincipal?.nombre || 'Sin asignar'}
                    </strong>
                  </span>
                  {linkedPropietarioPrincipal?.nifCif && (
                    <span className="font-mono text-[11px] text-slate-400">({linkedPropietarioPrincipal.nifCif})</span>
                  )}
                </div>

                {selectedInmueble.estado === 'alquilado' && (
                  <div className="inline-flex items-center gap-1.5 bg-purple-50 border border-purple-200 text-purple-900 px-2.5 py-1 rounded-lg">
                    <UserCheck className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                    <span>
                      Inquilino actual:{' '}
                      <strong className="text-purple-950 font-bold">
                        {etiquetaInquilinosDe(selectedInmueble, activeContract)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 text-left sm:text-right flex-wrap">
              <div>
                <p className="text-2xl font-extrabold text-blue-600">{formatEuro(selectedInmueble.precio)} <span className="text-sm font-normal text-slate-500">/ mes</span></p>
                <p className="text-xs text-slate-500 mt-0.5">Fianza: {selectedInmueble.fianzaMeses} mes(es)</p>
              </div>

              {/* Edit Property Button */}
              <button
                onClick={() => handleOpenEditModal(selectedInmueble, 'general')}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                title="Editar precio, descripción y datos del inmueble"
              >
                <Edit className="w-4 h-4" />
                <span>Editar Inmueble</span>
              </button>

              <button
                onClick={() => handleOpenEditModal(selectedInmueble, 'fiscal')}
                className="px-3.5 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                title="Editar apartado fiscal y datos de arrendador"
              >
                <FileCheck2 className="w-4 h-4 text-indigo-600" />
                <span>Apartado Fiscal</span>
              </button>

              <button
                onClick={() => setGestionImagenesInmueble(selectedInmueble)}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                title="Gestionar galería de fotos del inmueble"
              >
                <Camera className="w-4 h-4 text-blue-400" />
                <span>Gestionar imágenes</span>
              </button>

              <button
                onClick={() => setVerAgendaInmueble(selectedInmueble)}
                className="px-3 py-2 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                title="Consultar agenda de visitas existente"
              >
                <CalendarCheck className="w-4 h-4 text-blue-600" />
                <span className="hidden sm:inline">Ver agenda</span>
              </button>

              {onOpenConfigurarAgenda && (
                <button
                  onClick={() => onOpenConfigurarAgenda(selectedInmueble.id)}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                  title="Configurar agenda de visitas"
                >
                  <Clock className="w-4 h-4" />
                  <span className="hidden sm:inline">Crear agenda</span>
                </button>
              )}

              {puedeOfrecerBaja(selectedInmueble) && (
                <button
                  onClick={() => setInmuebleABaja(selectedInmueble)}
                  className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl transition-colors font-semibold text-xs flex items-center gap-1.5"
                  title="Dar de baja el inmueble (se conserva todo el histórico)"
                >
                  <Archive className="w-4 h-4" />
                  <span className="hidden sm:inline">Dar de baja</span>
                </button>
              )}
            </div>
          </div>

          {/* Description Section */}
          {selectedInmueble.descripcion && (
            <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Descripción del Inmueble</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                {selectedInmueble.descripcion}
              </p>
            </div>
          )}

          {/* Core Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1 text-xs text-slate-600">
            <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
              <Bed className="w-4 h-4 text-slate-400" />
              <span>Habitaciones: <strong className="text-slate-900">{selectedInmueble.habitaciones}</strong></span>
            </div>
            <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
              <Bath className="w-4 h-4 text-slate-400" />
              <span>Baños: <strong className="text-slate-900">{selectedInmueble.banos}</strong></span>
            </div>
            <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
              <Maximize2 className="w-4 h-4 text-slate-400" />
              <span>Superficie: <strong className="text-slate-900">{selectedInmueble.superficie} m²</strong></span>
            </div>
            <div className="flex items-center gap-2 p-3 bg-blue-50/60 rounded-xl border border-blue-100">
              <Users className="w-4 h-4 text-blue-600" />
              <span>Candidatos: <strong className="text-blue-600">{interestedCandidates.length}</strong></span>
            </div>
          </div>

          {/* AUDITORÍA UX PROPIETARIO (2026-09-29 · FASES 8/12): franja de titularidad
              siempre visible en la parte alta de la ficha. Presenta lo que YA existe
              (entidad vinculada y/o snapshot fiscal) y enlaza con el editor fiscal
              existente; no duplica ni reescribe el apartado fiscal completo. */}
          <div className="p-3.5 bg-indigo-50/60 border border-indigo-200 rounded-2xl flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="text-slate-600">
                Titular del inmueble:{' '}
                <strong className="text-slate-900" data-tour="ficha-titular">
                  {etiquetaTitularesDe(selectedInmueble) ||
                    linkedPropietarioPrincipal?.nombre ||
                    'Sin configurar'}
                </strong>
                {(df?.propietarioPrincipal?.nifDni || linkedPropietarioPrincipal?.nifCif) && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {' '}
                    · {df?.propietarioPrincipal?.nifDni || linkedPropietarioPrincipal?.nifCif}
                  </span>
                )}
              </span>
            </div>
            {df?.tieneSegundoPropietario && df?.segundoPropietario && (
              <span className="text-slate-600 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-500" />
                Cotitular: <strong className="text-slate-900">{df.segundoPropietario.nombre}</strong>
              </span>
            )}
            <button
              type="button"
              onClick={() => handleOpenEditModal(selectedInmueble, 'fiscal')}
              className="ml-auto px-3 py-1.5 bg-white hover:bg-indigo-50 border border-indigo-300 text-indigo-700 rounded-xl text-[11px] font-bold transition-colors flex items-center gap-1.5"
            >
              <Edit className="w-3.5 h-3.5" />
              {tieneDatosFiscales ? 'Editar titularidad' : 'Configurar titularidad'}
            </button>
          </div>

          {/* FISCAL DATA CARD */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/50">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="font-bold text-sm">Apartado Fiscal y Datos del Arrendador</h3>
                  <p className="text-[11px] text-slate-400">Datos preparados para formalización de contrato LAU y pólizas de impago</p>
                </div>
              </div>
              <button
                onClick={() => handleOpenEditModal(selectedInmueble, 'fiscal')}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Editar Fiscal</span>
              </button>
            </div>

            {tieneDatosFiscales ? (
              <div className="p-5 space-y-5 text-xs">
                {/* Inmueble Fiscal Info */}
                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-3 flex items-center gap-1.5 uppercase tracking-wider text-indigo-700">
                    <Building className="w-4 h-4 text-indigo-600" />
                    Identificación Inmueble y Registro
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Referencia Catastral</span>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold text-slate-900 text-xs truncate">
                          {selectedInmueble.referenciaCatastral || df?.referenciaCatastral || 'No asignada'}
                        </span>
                        {(selectedInmueble.referenciaCatastral || df?.referenciaCatastral) && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyToClipboard(selectedInmueble.referenciaCatastral || df?.referenciaCatastral || '', 'catastro')}
                              className="p-1 hover:bg-slate-100 text-slate-500 rounded"
                              title="Copiar referencia"
                            >
                              {copiedField === 'catastro' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                            <a
                              href="https://www1.sedecatastro.gob.es/CYGConsulta/OVCConsultaCriterios.aspx"
                              target="_blank"
                              rel="noreferrer"
                              className="p-1 hover:bg-slate-100 text-indigo-600 rounded"
                              title="Consultar en Sede del Catastro"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Código Postal y Ciudad</span>
                      <span className="font-semibold text-slate-900 text-xs">
                        {selectedInmueble.codigoPostal || df?.codigoPostal || '—'} {selectedInmueble.ciudad}
                      </span>
                    </div>

                    {selectedInmueble.datosCatastrales && (
                      <div className="p-3 bg-white rounded-xl border border-indigo-200">
                        <span className="text-[10px] uppercase font-bold text-indigo-400 block mb-0.5 flex items-center gap-1">
                          <Landmark className="w-3 h-3" /> Datos catastrales
                        </span>
                        <span className="font-semibold text-slate-900 text-[11px] block">
                          {selectedInmueble.datosCatastrales.anioConstruccion
                            ? `Año ${selectedInmueble.datosCatastrales.anioConstruccion} (${new Date().getFullYear() - selectedInmueble.datosCatastrales.anioConstruccion} años)`
                            : 'Año sin indicar'}
                          {selectedInmueble.datosCatastrales.superficieCatastralConstruida
                            ? ` · ${selectedInmueble.datosCatastrales.superficieCatastralConstruida} m² cat.`
                            : ''}
                        </span>
                        {selectedInmueble.datosCatastrales.valorCatastral ? (
                          <span className="text-[10px] text-slate-500 block">
                            Valor catastral {selectedInmueble.datosCatastrales.valorCatastral.toLocaleString('es-ES')} € (no es valor de mercado)
                          </span>
                        ) : null}
                      </div>
                    )}

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">IBAN Cobro de Renta</span>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-semibold text-slate-900 text-xs">
                          {df?.ibanCobro || 'No configurado'}
                        </span>
                        {df?.ibanCobro && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(df.ibanCobro!, 'iban')}
                            className="p-1 hover:bg-slate-100 text-slate-500 rounded shrink-0"
                            title="Copiar IBAN"
                          >
                            {copiedField === 'iban' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {(selectedInmueble.valorAdquisicion !== undefined ||
                      selectedInmueble.gastosCompra !== undefined ||
                      selectedInmueble.porcentajeSuelo !== undefined ||
                      selectedInmueble.valoracionEstimada !== undefined ||
                      (selectedInmueble.valoracionesAnuales && selectedInmueble.valoracionesAnuales.length > 0)) && (
                      <div className="p-3 bg-white rounded-xl border border-emerald-200 sm:col-span-2 lg:col-span-3 space-y-2">
                        <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                          Datos patrimoniales y base de amortización
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Compra</span>
                            <span className="font-bold text-slate-900">
                              {selectedInmueble.valorAdquisicion !== undefined ? `${selectedInmueble.valorAdquisicion.toLocaleString('es-ES')} €` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Gastos compra</span>
                            <span className="font-bold text-slate-900">
                              {selectedInmueble.gastosCompra !== undefined ? `${selectedInmueble.gastosCompra.toLocaleString('es-ES')} €` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">% suelo</span>
                            <span className="font-bold text-slate-900">
                              {selectedInmueble.porcentajeSuelo !== undefined ? `${selectedInmueble.porcentajeSuelo} %` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Valoración actual</span>
                            <span className="font-bold text-slate-900">
                              {selectedInmueble.valoracionEstimada !== undefined ? `${selectedInmueble.valoracionEstimada.toLocaleString('es-ES')} €` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Fecha adquisición</span>
                            <span className="font-bold text-slate-900">
                              {selectedInmueble.fechaAdquisicion || '—'}
                            </span>
                          </div>
                        </div>
                        {(selectedInmueble.datosCatastrales?.valorCatastral !== undefined ||
                          selectedInmueble.datosCatastrales?.valorSuelo !== undefined ||
                          selectedInmueble.datosCatastrales?.valorConstruccion !== undefined) && (
                          <div className="pt-2 border-t border-emerald-100 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                            {selectedInmueble.datosCatastrales?.valorCatastral !== undefined && (
                              <span>
                                Valor catastral:{' '}
                                <strong className="text-slate-900">
                                  {selectedInmueble.datosCatastrales.valorCatastral.toLocaleString('es-ES')} €
                                </strong>
                              </span>
                            )}
                            {selectedInmueble.datosCatastrales?.valorSuelo !== undefined && (
                              <span>
                                Suelo:{' '}
                                <strong className="text-slate-900">
                                  {selectedInmueble.datosCatastrales.valorSuelo.toLocaleString('es-ES')} €
                                </strong>
                              </span>
                            )}
                            {selectedInmueble.datosCatastrales?.valorConstruccion !== undefined && (
                              <span>
                                Construcción:{' '}
                                <strong className="text-slate-900">
                                  {selectedInmueble.datosCatastrales.valorConstruccion.toLocaleString('es-ES')} €
                                </strong>
                              </span>
                            )}
                          </div>
                        )}
                        {(() => {
                          const amort = calcularAmortizacionAnualOrientativa(selectedInmueble);
                          if (!amort) return null;
                          return (
                            <div className="pt-2 border-t border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900">
                              <span>
                                <strong>Amortización anual orientativa (3 %):</strong>{' '}
                                {amort.cuotaAnual3Pct.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                                <span className="text-emerald-700"> (base {amort.baseAmortizable.toLocaleString('es-ES')} €)</span>
                              </span>
                              <span className="text-[10px] text-slate-500">
                                Sobre coste de compra; prevalece el mayor frente al valor catastral de construcción.
                              </span>
                            </div>
                          );
                        })()}
                        {selectedInmueble.valoracionesAnuales && selectedInmueble.valoracionesAnuales.length > 0 && (
                          <div className="pt-2 border-t border-slate-100">
                            <span className="text-[10px] font-semibold text-slate-500 block mb-1">Histórico anual</span>
                            <div className="flex flex-wrap gap-2">
                              {[...selectedInmueble.valoracionesAnuales]
                                .sort((a, b) => b.anio - a.anio)
                                .map((v) => (
                                  <span key={v.anio} className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                                    <strong>{v.anio}:</strong>{' '}
                                    {v.valorMercado !== undefined ? `${v.valorMercado.toLocaleString('es-ES')} €` : '—'}
                                    {v.deudaHipoteca ? ` · deuda ${v.deudaHipoteca.toLocaleString('es-ES')} €` : ''}
                                  </span>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Certificado Energético</span>
                      <span className="font-semibold text-slate-900 text-xs">
                        {df?.certificadoEnergetico || 'Pendiente'}
                      </span>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Nº Registro Propiedad</span>
                      <span className="font-semibold text-slate-900 text-xs">
                        {df?.numeroRegistroPropiedad || 'No indicado'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Arrendador Principal */}
                <div className="pt-2 border-t border-slate-200/80">
                  <h4 className="font-bold text-slate-800 text-xs mb-3 flex items-center gap-1.5 uppercase tracking-wider text-indigo-700">
                    <User className="w-4 h-4 text-indigo-600" />
                    Arrendador / Propietario Principal
                  </h4>
                  <div className="p-4 bg-white rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Nombre / Razón Social</span>
                      <strong className="text-slate-900 text-xs">{df?.propietarioPrincipal?.nombre || 'Propietario'}</strong>
                      {df?.propietarioPrincipal?.esPersonaJuridica && (
                        <span className="inline-block px-1.5 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded ml-1.5">Persona Jurídica / Sociedad</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">NIF / CIF / DNI</span>
                      <span className="font-mono font-semibold text-slate-800 text-xs">{df?.propietarioPrincipal?.nifDni || 'No indicado'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Dirección Fiscal</span>
                      <span className="text-slate-700 text-xs">{df?.propietarioPrincipal?.direccion || 'Misma que el inmueble'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Contacto Arrendador</span>
                      <span className="text-slate-700 text-xs block">{df?.propietarioPrincipal?.telefono || '—'}</span>
                      <span className="text-slate-500 text-[11px] truncate block">{df?.propietarioPrincipal?.email || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Segundo Propietario si existe */}
                {df?.tieneSegundoPropietario && df?.segundoPropietario && (
                  <div className="pt-2 border-t border-slate-200/80">
                    <h4 className="font-bold text-slate-800 text-xs mb-3 flex items-center gap-1.5 uppercase tracking-wider text-indigo-700">
                      <Users className="w-4 h-4 text-indigo-600" />
                      Segundo Propietario / Co-Arrendador
                    </h4>
                    <div className="p-4 bg-white rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Nombre / Razón Social</span>
                        <strong className="text-slate-900 text-xs">{df.segundoPropietario.nombre}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">NIF / CIF</span>
                        <span className="font-mono font-semibold text-slate-800 text-xs">{df.segundoPropietario.nifDni || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Dirección</span>
                        <span className="text-slate-700 text-xs">{df.segundoPropietario.direccion || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Contacto</span>
                        <span className="text-slate-700 text-xs block">{df.segundoPropietario.telefono || '—'}</span>
                        <span className="text-slate-500 text-[11px] truncate block">{df.segundoPropietario.email || '—'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center bg-white space-y-3">
                <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6" />
                </div>
                <div className="max-w-md mx-auto">
                  <h4 className="font-bold text-slate-900 text-sm">Apartado fiscal no configurado</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Añade la referencia catastral, IBAN de cobro y datos del arrendador para automatizar contratos LAU y pólizas de seguro de impago sin reescribirlos.
                  </p>
                </div>
                <button
                  onClick={() => handleOpenEditModal(selectedInmueble, 'fiscal')}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Configurar datos fiscales ahora</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* HISTORIAL DE CONTRATOS E INQUILINOS PERMANENTE DEL INMUEBLE */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
                <History className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-lg">Historial de Contratos e Inquilinos</h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">
                    {propertyContracts.length} registro(s)
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Toda la historia de alquileres se conserva permanentemente vinculada al ID del inmueble (<span className="font-mono font-semibold text-slate-700">{selectedInmueble.id}</span>)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
              {onSaveContrato && selectedInmueble && (
                <button
                  type="button"
                  onClick={() =>
                    setModalGestionContrato({
                      modo: 'HISTORICO',
                      inmuebleId: selectedInmueble.id,
                    })
                  }
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <History className="w-4 h-4 text-indigo-600" />
                  <span>+ Añadir contrato anterior</span>
                </button>
              )}

              {onOpenFormalizarModal && (
                <button
                  type="button"
                  onClick={() => {
                    if (interestedCandidates.length > 0) {
                      setSelectedCandidatoParaContrato(interestedCandidates[0].id);
                    } else if (candidatos.length > 0) {
                      setSelectedCandidatoParaContrato(candidatos[0].id);
                    }
                    setShowFormalizarNuevoContratoModal(true);
                  }}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <FileSignature className="w-4 h-4" />
                  <span>Formalizar Nuevo Contrato</span>
                </button>
              )}
            </div>
          </div>

          {/* Si existe Contrato Vigente */}
          {activeContract ? (
            <div className="p-4 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-blue-50/60 border border-purple-200/90 rounded-2xl space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-purple-700 text-white shadow-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>CONTRATO EN VIGOR</span>
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-700 bg-white/80 px-2 py-0.5 rounded-md border border-purple-200">
                    Ref: {activeContract.id}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {onOpenFormalizarModal && (
                    <button
                      type="button"
                      onClick={() => {
                        const cand = candidatos.find((c) => c.id === activeContract.candidatoId) || ({
                          id: activeContract.candidatoId,
                          nombre: activeContract.candidatoNombre,
                          email: activeContract.candidatoEmail,
                          telefono: activeContract.candidatoTelefono,
                          dni: activeContract.candidatoDni,
                          inmuebleId: selectedInmueble.id,
                          estado: 'aprobado',
                          puntuacionScoring: 85,
                        } as unknown as Candidato);
                        onOpenFormalizarModal(cand, selectedInmueble, activeContract);
                      }}
                      className="px-3 py-1.5 bg-white border border-purple-300 hover:bg-purple-100 text-purple-800 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>Ver / Editar Contrato</span>
                    </button>
                  )}

                  {onSaveContrato && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setModalGestionContrato({
                            modo: 'EDITAR_FECHAS',
                            contrato: activeContract,
                            inmuebleId: selectedInmueble.id,
                          })
                        }
                        className="px-3 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-800 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title="Modificar fecha de inicio o fin y recalcular automáticamente las mensualidades"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Editar fechas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setModalGestionContrato({
                            modo: 'ACTUALIZAR_RENTA',
                            contrato: activeContract,
                            inmuebleId: selectedInmueble.id,
                          })
                        }
                        className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title="Subir o actualizar la renta desde fecha futura sin alterar pagos pasados"
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>Subir renta</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setModalGestionContrato({
                            modo: 'BAJA_REEMPLAZO',
                            contrato: activeContract,
                            inmuebleId: selectedInmueble.id,
                          })
                        }
                        className="px-3 py-1.5 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title="Dar de baja al inquilino saliente (conservando todos sus datos y pagos para Hacienda) y crear nuevo contrato"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>Baja / Cambio</span>
                      </button>
                    </>
                  )}

                  {onRecomercializarInmueble && selectedInmueble && (
                    <button
                      type="button"
                      onClick={() =>
                        onRecomercializarInmueble(selectedInmueble.id, activeContract?.id)
                      }
                      className="px-3 py-1.5 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1"
                      title="El inquilino se va: abre un expediente de salida, inspección y nueva comercialización"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Recomercializar</span>
                    </button>
                  )}

                  {onFinalizarContrato && (
                    <button
                      type="button"
                      disabled={isFinalizandoContrato}
                      onClick={async () => {
                        const { confirmado } = await confirmar({
                          titulo: 'Finalizar alquiler',
                          mensaje: `¿Confirmas la finalización del contrato con ${activeContract.candidatoNombre}?`,
                          detalle:
                            'El contrato pasará a estado FINALIZADO (conservado permanentemente en el historial de este inmueble) y la vivienda quedará en estado DISPONIBLE para un nuevo alquiler.',
                          etiquetaConfirmar: 'Finalizar alquiler',
                          etiquetaEjecutando: 'Finalizando…',
                          peligroso: true,
                          alConfirmar: async () => {
                            const { ok } = await ejecutarOperacion({
                              accion: () => onFinalizarContrato(activeContract.id),
                              mensajeExito: 'Alquiler finalizado; la vivienda queda disponible.',
                              mensajeError: 'No se ha podido finalizar el alquiler.',
                              origenesDatos: ['contratos', 'inmuebles'],
                            });
                            if (!ok) throw new Error('No se ha podido finalizar el alquiler.');
                          },
                        });
                        if (!confirmado) return;
                      }}
                      className="px-3 py-1.5 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1 disabled:opacity-50"
                      title="Concluir el alquiler actual y dejar la vivienda disponible"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{isFinalizandoContrato ? 'Finalizando...' : 'Finalizar Alquiler'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-3.5 rounded-xl border border-purple-100 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Inquilino Actual</span>
                  <strong className="text-slate-900 text-xs block font-bold">{activeContract.candidatoNombre}</strong>
                  <span className="font-mono text-slate-500 text-[11px] block">{activeContract.candidatoDni || 'DNI no indicado'}</span>
                  {activeContract.candidatoTelefono && (
                    <span className="text-slate-500 text-[11px] block mt-0.5">{activeContract.candidatoTelefono}</span>
                  )}
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Periodo y Duración</span>
                  <span className="font-semibold text-slate-800 block">
                    {formatDate(activeContract.fechaInicioContrato)} → {activeContract.fechaFinContrato ? formatDate(activeContract.fechaFinContrato) : 'En vigor (LAU)'}
                  </span>
                  <span className="text-[11px] text-slate-500 block">Duración: {activeContract.duracionAnos || 1} año(s)</span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Renta & Fianza</span>
                  <strong className="text-indigo-700 text-sm block font-extrabold">{formatEuro(activeContract.rentaMensual)} / mes</strong>
                  <span className="text-[11px] text-slate-500 block">Fianza Legal: {formatEuro(activeContract.fianzaLegalImporte)}</span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Modalidad & Póliza</span>
                  <span className="font-semibold text-slate-800 text-xs block">
                    {activeContract.modalidadAlquiler === 'habitaciones' ? 'Alquiler por Habitaciones' : 'Vivienda Completa'}
                  </span>
                  <span className={`text-[11px] font-medium block mt-0.5 ${
                    activeContract.evaluacionAsegurabilidad?.dictamen === 'APTO_RECOMENDADO' ? 'text-emerald-700' : 'text-slate-500'
                  }`}>
                    Seguro Impago: {activeContract.evaluacionAsegurabilidad?.dictamen === 'APTO_RECOMENDADO' ? 'Apto Asegurable' : 'En tramitación'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-bold text-emerald-900">Inmueble actualmente disponible</span>
                  <p className="text-[11px] text-emerald-700">Sin contrato activo en curso. Listo para seleccionar candidato y formalizar nuevo contrato.</p>
                </div>
              </div>
              {onOpenFormalizarModal && (
                <button
                  type="button"
                  onClick={() => {
                    if (interestedCandidates.length > 0) {
                      setSelectedCandidatoParaContrato(interestedCandidates[0].id);
                    } else if (candidatos.length > 0) {
                      setSelectedCandidatoParaContrato(candidatos[0].id);
                    }
                    setShowFormalizarNuevoContratoModal(true);
                  }}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs shrink-0 transition-colors"
                >
                  Formalizar Contrato
                </button>
              )}
            </div>
          )}

          {/* Histórico de contratos cerrados / finalizados */}
          <div className="space-y-2.5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-amber-600" />
                <span>Contratos anteriores / no vigentes ({historicalContracts.length}) — Conservados para Hacienda (AEAT)</span>
              </h4>
            </div>

            {historicalContracts.length > 0 ? (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                {historicalContracts.map((hist) => {
                  const estadoInfo = getFormalizacionEstadoInfo(hist.estado);
                  const cobrosHist = (hist.registroCobros || []).filter(
                    (cb) => cb.estado !== 'ANULADO' && cb.estado !== 'DEVUELTO'
                  );
                  const cobrosPagadosHist = cobrosHist.filter(
                    (cb) =>
                      cb.estado === 'PAGADO' ||
                      cb.estado === 'RECIBIDO' ||
                      cb.estado === 'VERIFICADO' ||
                      (Number(cb.importeRecibido) || 0) > 0
                  );
                  const totalRecibidoHist = cobrosHist.reduce(
                    (acc, cb) => acc + (Number(cb.importeRecibido) || 0),
                    0
                  );
                  return (
                    <div
                      key={hist.id}
                      className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col gap-3 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-slate-900 font-bold text-sm">
                            {hist.candidatoNombre}
                            {hist.cotitularNombre ? ` / ${hist.cotitularNombre}` : ''}
                          </strong>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${estadoInfo.badgeClass}`}>
                            {estadoInfo.label}
                          </span>
                          <span className="text-slate-400 text-[11px] font-mono">Ref: {hist.id}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                          {onSaveContrato && (
                            <button
                              type="button"
                              onClick={() =>
                                setModalGestionContrato({
                                  modo: 'EDITAR_FECHAS',
                                  contrato: hist,
                                  inmuebleId: selectedInmueble.id,
                                })
                              }
                              className="px-3 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                              title="Modificar fecha de inicio o fin de este contrato y recalcular los meses abonados o descontados"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Editar fechas</span>
                            </button>
                          )}
                          {onOpenFormalizarModal && (
                            <button
                              type="button"
                              onClick={() => {
                                const cand = candidatos.find((c) => c.id === hist.candidatoId) || ({
                                  id: hist.candidatoId,
                                  nombre: hist.candidatoNombre,
                                  email: hist.candidatoEmail,
                                  telefono: hist.candidatoTelefono,
                                  dni: hist.candidatoDni,
                                  inmuebleId: selectedInmueble.id,
                                  estado: 'aprobado',
                                  puntuacionScoring: 80,
                                } as unknown as Candidato);
                                onOpenFormalizarModal(cand, selectedInmueble, hist);
                              }}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Ver / Editar pagos
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                            Inquilino(s)
                          </span>
                          <span className="font-semibold text-slate-800 block">
                            {hist.candidatoNombre}
                            {hist.candidatoDni ? ` (${hist.candidatoDni})` : ''}
                          </span>
                          {hist.cotitularNombre && (
                            <span className="text-[11px] text-slate-600 block">
                              Co-titular: {hist.cotitularNombre}
                              {hist.cotitularDni ? ` (${hist.cotitularDni})` : ''}
                            </span>
                          )}
                          {(hist.candidatoTelefono || hist.candidatoEmail) && (
                            <span className="text-[11px] text-slate-500 block truncate">
                              {[hist.candidatoTelefono, hist.candidatoEmail].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>

                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                            Fecha inicio / Fecha fin
                          </span>
                          <span className="font-semibold text-slate-800 block tabular-nums">
                            {formatDate(hist.fechaInicioContrato)}
                          </span>
                          <span className="text-[11px] text-slate-600 block tabular-nums">
                            Fin: {hist.fechaFinContrato ? formatDate(hist.fechaFinContrato) : 'No indicada'}
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                            Renta y fianza
                          </span>
                          <span className="font-semibold text-slate-800 block tabular-nums">
                            {formatEuro(hist.rentaMensual)} / mes
                          </span>
                          <span className="text-[11px] text-slate-600 block tabular-nums">
                            Fianza: {formatEuro(hist.fianzaLegalImporte)}
                          </span>
                        </div>

                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                            Cuantía total recibida
                          </span>
                          <span className="font-bold text-emerald-700 text-sm block tabular-nums">
                            {formatEuro(totalRecibidoHist)}
                          </span>
                          <span className="text-[11px] text-slate-500 block tabular-nums">
                            {cobrosPagadosHist.length > 0
                              ? `${cobrosPagadosHist.length} cobro(s) registrado(s)`
                              : 'Sin cobros registrados aún'}
                          </span>
                        </div>
                      </div>

                      {hist.motivoBaja && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                          <strong>Motivo de baja:</strong> {hist.motivoBaja}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-xl border border-dashed border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-700">
                    No hay contratos anteriores registrados en esta vivienda
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Si tuviste inquilinos antes o no se recuperaron al importar, añádelos aquí manualmente con fecha de inicio, fin, cuantía y sus datos para la declaración de la renta.
                  </p>
                </div>
                {onSaveContrato && selectedInmueble && (
                  <button
                    type="button"
                    onClick={() =>
                      setModalGestionContrato({
                        modo: 'HISTORICO',
                        inmuebleId: selectedInmueble.id,
                      })
                    }
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    + Añadir contrato anterior
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* BLOQUE 1: CENTRO OPERATIVO DEL INMUEBLE (resumen + seguros + averías + histórico) */}
        {selectedInmueble && (
          <CentroOperativoInmueblePanel
            inmueble={selectedInmueble}
            cobros={propertyCobros}
            contratos={contratos}
            currentUser={currentUser}
            onAbrirSeccionGlobal={onAbrirSeccionGlobal}
          />
        )}

        {/* GESTIÓN DE COBROS DE ALQUILER (INMUEBLE → CONTRATO → INQUILINO) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-lg">Control Mensual de Cobros de Alquiler</h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold">
                    {propertyCobros.length} periodo(s)
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Seguimiento de rentas, pagos recibidos, retrasos y justificantes de este inmueble
                </p>
              </div>
            </div>
          </div>

          {/* Resumen numérico del inmueble */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Previsto Total</span>
              <span className="text-lg font-bold font-mono text-slate-900 block mt-0.5">
                {propertyCobrosMetrics.totalPrevisto.toLocaleString('es-ES', { minimumFractionDigits: 0 })} €
              </span>
              <span className="text-[10px] text-slate-400">{propertyCobros.length} mensualidades</span>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
              <span className="text-[10px] uppercase font-bold text-emerald-800 block">Cobrado</span>
              <span className="text-lg font-bold font-mono text-emerald-700 block mt-0.5">
                {propertyCobrosMetrics.totalRecibido.toLocaleString('es-ES', { minimumFractionDigits: 0 })} €
              </span>
              <span className="text-[10px] text-emerald-600 font-semibold">
                {propertyCobrosMetrics.countCobrados} cobros recibidos
              </span>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
              <span className="text-[10px] uppercase font-bold text-amber-800 block">Pendiente</span>
              <span className="text-lg font-bold font-mono text-amber-700 block mt-0.5">
                {propertyCobrosMetrics.totalPendiente.toLocaleString('es-ES', { minimumFractionDigits: 0 })} €
              </span>
              <span className="text-[10px] text-amber-600">{propertyCobrosMetrics.countPendientes} en curso</span>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
              <span className="text-[10px] uppercase font-bold text-rose-800 block">Retrasos / Incidencias</span>
              <span className="text-lg font-bold font-mono text-rose-700 block mt-0.5">
                {(propertyCobrosMetrics.totalRetrasado + propertyCobrosMetrics.totalIncidencias).toLocaleString('es-ES', { minimumFractionDigits: 0 })} €
              </span>
              <span className="text-[10px] text-rose-600">
                {propertyCobrosMetrics.countRetrasados} retrasos · {propertyCobrosMetrics.countIncidencias} inc.
              </span>
            </div>
          </div>

          {propertyCobros.length === 0 ? (
            <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
              <p className="font-semibold text-slate-700 text-xs">Sin cobros generados para este inmueble</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Al existir contratos formalizados, los periodos mensuales se generarán y vincularán automáticamente aquí.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Periodo</th>
                      <th className="py-2.5 px-3">Inquilino</th>
                      <th className="py-2.5 px-3 text-right">Previsto</th>
                      <th className="py-2.5 px-3 text-right">Recibido</th>
                      <th className="py-2.5 px-3">Fecha Cobro</th>
                      <th className="py-2.5 px-3 text-center">Estado</th>
                      <th className="py-2.5 px-3 text-center">Justificante</th>
                      <th className="py-2.5 px-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {propertyCobros.map((cobro) => (
                      <tr key={cobro.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {cobro.nombreMes}
                          <span className="text-[10px] text-slate-400 block font-normal">
                            Límite: día {cobro.fechaVencimiento.split('-')[2] || 5}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-semibold text-slate-800">{cobro.inquilinoNombre}</span>
                          {cobro.inquilinoDni && (
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {cobro.inquilinoDni}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-700 whitespace-nowrap">
                          {cobro.importePrevisto.toFixed(2)} €
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {cobro.importeRecibido > 0 ? (
                            <span className="font-mono font-bold text-emerald-700">
                              {cobro.importeRecibido.toFixed(2)} €
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono">0,00 €</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                          {cobro.fechaPago || <span className="text-slate-400 italic">—</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              cobro.estado === 'RECIBIDO' || cobro.estado === 'VERIFICADO'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : cobro.estado === 'RETRASADO'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : cobro.estado === 'INCIDENCIA'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {cobro.estado}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {cobro.justificante ? (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200"
                              title={cobro.justificante.nombreArchivo}
                            >
                              <Paperclip className="w-3 h-3 text-blue-600" />
                              <span className="max-w-[70px] truncate">{cobro.justificante.nombreArchivo}</span>
                            </span>
                          ) : (
                            <span className="text-slate-300 text-[10px]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {onSaveContrato && (
                            <button
                              type="button"
                              onClick={() => handleOpenPayModal(cobro)}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-lg text-[11px] transition-colors inline-flex items-center gap-1"
                            >
                              <Banknote className="w-3 h-3" />
                              <span>{cobro.importeRecibido > 0 ? 'Editar' : 'Registrar'}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FASE 4: Mantenimiento Preventivo, Garantías e Historial Técnico */}
        {selectedInmueble && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <MantenimientoInmueblePanel
              inmueble={selectedInmueble}
              propietarios={propietarios}
              profesionales={profesionales}
              currentUser={currentUser || undefined}
            />
          </div>
        )}

        {/* FASE 4.5: Circuito Operativo de Reformas y Revalorización */}
        {selectedInmueble && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <ReformasInmueblePanel
              inmueble={selectedInmueble}
              profesionales={profesionales}
              currentUser={currentUser || undefined}
            />
          </div>
        )}

        {/* ARENA C: Ficha Técnica e Inventario del Inmueble */}
        {selectedInmueble && (
          <FichaTecnicaInventarioPanel
            inmueble={selectedInmueble}
            currentUser={currentUser}
            profesional={null}
            onUpdateInmueble={onUpdateInmueble}
          />
        )}

        {/* ARENA C: Gestión de Habitaciones */}
        {selectedInmueble && (
          <HabitacionesInmueblePanel
            inmueble={selectedInmueble}
            currentUser={currentUser}
            profesional={null}
            contratos={contratos}
            onUpdateInmueble={onUpdateInmueble}
          />
        )}

        {/* GAP 5: SINDICACIÓN Y PUBLICACIÓN MULTICANAL (capa desacoplada, solo exporta) */}
        <PublicacionInmueblesPanel inmueble={selectedInmueble} currentUser={currentUser} />

        {/* Candidates Interested in this Property */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-lg">Candidatos Interesados ({interestedCandidates.length})</h3>
              <p className="text-xs text-slate-500">Solicitantes vinculados a esta vivienda</p>
            </div>
          </div>

          {interestedCandidates.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="font-medium">No hay candidatos registrados para esta vivienda todavía.</p>
              <p className="text-xs text-slate-400 mt-1">Añade un nuevo candidato vinculándolo a este inmueble.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {interestedCandidates.map((cand) => (
                <div
                  {...propsInteraccion(() => onSelectCandidate(cand))}
                  key={cand.id}
                  onClick={() => onSelectCandidate(cand)}
                  className="p-4 rounded-xl border border-slate-200/80 hover:border-blue-400 bg-slate-50/50 hover:bg-slate-50 transition-all cursor-pointer space-y-3 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">
                        {cand.nombre.charAt(0)}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition-colors">
                          {cand.nombre}
                        </h4>
                        <p className="text-xs text-slate-500">{cand.telefono}</p>
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${getCandidateStatusBadgeStyle(cand.estado)}`}>
                      {getCandidateStatusLabel(cand.estado)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Ingresos:</span>
                      <strong className="text-slate-800">{formatEuro(cand.ingresosNetos)}/m</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Inquilinos:</span>
                      <strong className="text-slate-800">{cand.numPersonas} pers.</strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span>Score: <strong className="text-slate-800">{cand.scoreEstimado ? `${cand.scoreEstimado}/100` : 'En revisión'}</strong></span>
                    <span className="text-blue-600 font-medium group-hover:underline flex items-center gap-1">
                      Ver ficha completa
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    ) : (
      <>
        {filteredInmuebles.length === 0 && (
          <p role="status" className="rounded-xl bg-slate-50 p-4">
            {mostrarHistorico ? 'No hay inmuebles históricos con estos filtros.' : 'No hay viviendas operativas con estos filtros. Las viviendas dadas de baja se conservan en Histórico.'}
          </p>
        )}
        {/* Controls: Search & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por dirección, ciudad, catastro o propietario..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Filter State Tabs & Add Button */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 w-full sm:w-auto bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => { setMostrarHistorico(false); setFilterState('todos'); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex-1 sm:flex-initial ${
                filterState === 'todos' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos ({carteraOperativa.length})
            </button>
            <button
              onClick={() => setFilterState('disponible')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex-1 sm:flex-initial ${
                filterState === 'disponible' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Disponibles
            </button>
            <button
              onClick={() => setFilterState('alquilado')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex-1 sm:flex-initial ${
                filterState === 'alquilado' ? 'bg-white text-slate-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Alquilados
            </button>
            {inmueblesHistoricos.length > 0 && (
              <button
                onClick={() => { setMostrarHistorico((previo) => !previo); setFilterState('todos'); }}
                title="Inmuebles vendidos o dados de baja: se conservan en el histórico"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex-1 sm:flex-initial flex items-center gap-1.5 ${
                  mostrarHistorico ? 'bg-white text-amber-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                Histórico ({inmueblesHistoricos.length})
              </button>
            )}
          </div>

          {onAddInmueble && (
            <button
              onClick={abrirAltaGeneral}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Inmueble</span>
            </button>
          )}
        </div>
      </div>

      {/* Property Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredInmuebles.map((inm) => {
          const count = candidatos.filter((c) => c.inmuebleId === inm.id).length;
          const df = inm.datosFiscales;
          const hasFiscal = !!(inm.referenciaCatastral || df?.referenciaCatastral || df?.ibanCobro);
          const propName = etiquetaTitularesDe(inm);
          const activeContratoInm = contratos.find((c) => c.inmuebleId === inm.id && (c.estado === 'FORMALIZADO_ACTIVO' || c.esVigente));
          const historicosInm = contratos.filter(
            (c) =>
              c.inmuebleId === inm.id &&
              c.id !== activeContratoInm?.id &&
              (c.esVigente === false || c.estado === 'FINALIZADO' || c.estado === 'RESCINDIDO')
          );
          const totalRecibidoHistoricosInm = historicosInm.reduce(
            (sum, ctr) =>
              sum +
              (ctr.registroCobros || []).reduce(
                (s, cb) =>
                  cb.estado === 'ANULADO' || cb.estado === 'DEVUELTO'
                    ? s
                    : s + (Number(cb.importeRecibido) || 0),
                0
              ),
            0
          );

          return (
            <div
              key={inm.id}
              onClick={() => seleccionarInmueble(inm.id)}
              className="bg-white rounded-2xl border border-slate-200/80 hover:border-blue-400 overflow-hidden shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group relative"
            >
              <div>
                {/* Image / Header bar */}
                <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                  <img
                    src={getInmuebleCoverUrl(inm)}
                    alt={inm.direccion}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />

                  {/* Camera button on card image header */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setGestionImagenesInmueble(inm);
                    }}
                    className="absolute bottom-3 left-3 px-2.5 py-1 bg-slate-900/80 hover:bg-slate-900 text-white rounded-lg text-[11px] font-bold backdrop-blur-xs border border-white/20 shadow-sm flex items-center gap-1 transition-all z-10"
                    title="Gestionar imágenes del inmueble"
                  >
                    <Camera className="w-3.5 h-3.5 text-blue-400" />
                    <span>Fotos ({inm.images?.length || 0})</span>
                  </button>
                  <div className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold shadow-sm ${
                        inm.estado === 'disponible'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-800/80 backdrop-blur-xs text-slate-200'
                      }`}
                    >
                      {inm.estado === 'disponible' ? 'Disponible' : 'Alquilado'}
                    </span>

                    {inm.imagenIa && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/85 text-amber-300 backdrop-blur-xs flex items-center gap-1 border border-amber-400/40 shadow-xs">
                        <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>Generada con IA</span>
                      </span>
                    )}
                  </div>

                  {/* Edit and Delete buttons on property card */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEditModal(inm, 'general');
                      }}
                      className="p-1.5 rounded-full bg-slate-900/80 hover:bg-blue-600 text-white backdrop-blur-xs transition-colors shadow-sm"
                      title="Editar inmueble"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>

                    {puedeOfrecerBaja(inm) && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setInmuebleABaja(inm);
                        }}
                        className="p-1.5 rounded-full bg-slate-900/80 hover:bg-amber-600 text-white backdrop-blur-xs transition-colors shadow-sm"
                        title="Dar de baja el inmueble (se conserva todo el histórico)"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="absolute bottom-3 right-3 bg-slate-900/80 backdrop-blur-xs text-white px-3 py-1 rounded-xl font-bold text-sm">
                    {formatEuro(inm.precio)} / mes
                  </div>
                </div>

                {/* Body Details */}
                <div className="p-5 space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200">
                        {inm.id}
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200">
                        {inm.modalidadAlquiler === 'habitaciones' ? 'Habitaciones' : 'Completo'}
                      </span>
                      {propName && (
                        <span className="text-[10px] text-slate-600 truncate max-w-[170px]" title={propName}>
                          Prop: <strong className="text-slate-800 font-semibold">{propName}</strong>
                        </span>
                      )}
                      {inmuebleDadoDeBaja(inm) && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-200 ${claseCicloPatrimonial(inm)}`}
                        >
                          {inm.estadoPatrimonial === 'VENDIDO' ? 'Vendido' : 'Baja'}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors">
                      {inm.direccion}
                    </h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {inm.ciudad}
                      {inm.codigoPostal && <span className="font-mono text-slate-400">• CP {inm.codigoPostal}</span>}
                    </p>
                  </div>

                  {inm.estado === 'alquilado' && (
                    <div className="p-2 bg-purple-50/90 border border-purple-200/90 rounded-xl text-xs flex items-center gap-2 text-purple-900">
                      <UserCheck className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                      <span className="truncate">
                        Inquilino:{' '}
                        <strong className="font-bold text-purple-950">
                          {etiquetaInquilinosDe(inm, activeContratoInm)}
                        </strong>
                      </span>
                    </div>
                  )}

                  {historicosInm.length > 0 && (
                    <div className="px-2.5 py-1.5 bg-amber-50/80 border border-amber-200/80 rounded-xl text-[11px] flex items-center justify-between gap-2 text-amber-900">
                      <span className="flex items-center gap-1.5 truncate">
                        <History className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">
                          {historicosInm.length} contrato(s) anterior(es) (AEAT)
                        </span>
                      </span>
                      <span className="font-bold tabular-nums shrink-0">
                        {formatEuro(totalRecibidoHistoricosInm)}
                      </span>
                    </div>
                  )}

                  {inm.descripcion && (
                    <p className="text-xs text-slate-500 line-clamp-2 italic bg-slate-50 p-2 rounded-xl border border-slate-100">
                      "{inm.descripcion}"
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-100 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Bed className="w-3.5 h-3.5 text-slate-400" />
                      <span>{inm.habitaciones} hab.</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Bath className="w-3.5 h-3.5 text-slate-400" />
                      <span>{inm.banos} baño(s)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{inm.superficie} m²</span>
                    </div>
                  </div>

                  {/* Fiscal mini-badge */}
                  <div className="flex items-center justify-between pt-0.5 text-[11px]">
                    {hasFiscal ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-medium">
                        <FileCheck2 className="w-3 h-3 text-emerald-600" />
                        <span>Datos fiscales completos</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-medium">
                        <Info className="w-3 h-3 text-amber-600" />
                        <span>Fiscal pendiente de rellenar</span>
                      </span>
                    )}

                    {(inm.referenciaCatastral || df?.referenciaCatastral) && (
                      <span className="font-mono text-[10px] text-slate-500 truncate max-w-[140px]">
                        Ref: {inm.referenciaCatastral || df?.referenciaCatastral}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Card Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-blue-700 flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  {count} Candidatos
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditModal(inm, 'general');
                    }}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-600 text-slate-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition-all"
                    title="Editar datos e información del inmueble"
                  >
                    <Edit className="w-3.5 h-3.5 text-blue-600" />
                    <span>Editar</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditModal(inm, 'fiscal');
                    }}
                    className="px-2.5 py-1.5 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition-all"
                    title="Configurar o editar apartado fiscal"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Fiscal</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditModal(inm, 'titulares');
                    }}
                    className="px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition-all"
                    title="Gestionar los titulares de este inmueble"
                    data-testid={`abrir-titulares-${inm.id}`}
                  >
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Titulares</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setVerAgendaInmueble(inm);
                    }}
                    className="px-2.5 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition-all"
                    title="Consultar agenda de visitas existente para este inmueble"
                  >
                    <CalendarCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>Ver agenda</span>
                  </button>

                  {onOpenConfigurarAgenda && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenConfigurarAgenda(inm.id);
                      }}
                      className="px-2.5 py-1.5 bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition-all"
                      title="Crear agenda de visitas para este inmueble"
                    >
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      <span>Agenda</span>
                    </button>
                  )}

                  {onOpenLinkModal && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLinkModal(inm);
                      }}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-600 text-slate-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition-all"
                      title="Generar enlace de solicitud"
                    >
                      <LinkIcon className="w-3.5 h-3.5 text-blue-600" />
                      <span>Enlace</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      seleccionarInmueble(inm.id);
                    }}
                    className="text-slate-500 font-medium group-hover:text-blue-600 flex items-center gap-0.5 cursor-pointer"
                    aria-label={`Ver ficha de ${inm.direccion}`}
                  >
                    Ver
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      </>
    )}

      {/* EDIT PROPERTY MODAL DIALOG */}
      {inmuebleToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div ref={dialogoEdicion.refDialogo} {...dialogoEdicion.propsDialogo} className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 my-auto">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white shrink-0">
              <div className="flex items-center gap-2">
                <Edit className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-base">Editar Inmueble & Apartado Fiscal</h3>
              </div>
              <button
                aria-label="Cerrar"
                onClick={() => setInmuebleToEdit(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-3 gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setEditTab('general')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  editTab === 'general'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Datos Generales y Vivienda</span>
              </button>
              <button
                type="button"
                onClick={() => setEditTab('fiscal')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  editTab === 'fiscal'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileCheck2 className="w-4 h-4" />
                <span>Apartado Fiscal & Arrendador</span>
              </button>
              <button
                type="button"
                onClick={() => setEditTab('titulares')}
                data-testid="tab-titulares"
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  editTab === 'titulares'
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Titulares del inmueble</span>
              </button>
            </div>

            <form onSubmit={handleSaveEditSubmit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {editTab === 'general' ? (
                <>
                  <div className="p-3 bg-slate-100/90 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-800">Inmueble Físico Permanente:</span>{' '}
                        <span className="font-mono font-bold text-blue-700">{inmuebleToEdit.id}</span>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium">Historial conservado bajo este ID</span>
                  </div>

                  {/* UX-4: mismos mensajes por campo que en el alta. */}
                  {(erroresEdicion.general || hayErrores(erroresEdicion)) && (
                    <ResumenErrores mensaje={erroresEdicion.general ?? resumenErrores(erroresEdicion)} />
                  )}
                  {erroresTitularidad.length > 0 && <ResumenErrores mensaje={erroresTitularidad.join(' ')} />}

                  <div>
                    <label htmlFor="campo-direccion-del-inmueble" className="block font-semibold text-slate-700 mb-1">Dirección del Inmueble *</label>
                    <input
                      type="text"
                      required
                      aria-required
                      aria-invalid={Boolean(erroresEdicion.direccion)}
                      value={editDireccion}
                      onChange={(e) => setEditDireccion(e.target.value)}
                      className={`${claseEntrada(erroresEdicion.direccion)} font-semibold text-slate-900`}

                      aria-describedby="error-direccion"
                       id="campo-direccion-del-inmueble"/>
                    <ErrorCampo id="error-direccion" mensaje={erroresEdicion.direccion} />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="campo-ciudad" className="block font-semibold text-slate-700 mb-1">Ciudad *</label>
                      <input
                        type="text"
                        required
                        aria-required
                        aria-invalid={Boolean(erroresEdicion.ciudad)}
                        value={editCiudad}
                        onChange={(e) => setEditCiudad(e.target.value)}
                        className={`${claseEntrada(erroresEdicion.ciudad)} font-semibold text-slate-900`}

                        aria-describedby="error-ciudad"
                         id="campo-ciudad"/>
                      <ErrorCampo id="error-ciudad" mensaje={erroresEdicion.ciudad} />
                    </div>
                    <div>
                      <label htmlFor="campo-precio-alquiler-mes" className="block font-semibold text-slate-700 mb-1">Precio Alquiler (€/mes) *</label>
                      <input
                        type="number"
                        required
                        min="100"
                        value={editPrecio}
                        onChange={(e) => setEditPrecio(Number(e.target.value))}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-extrabold text-sm text-blue-700"

                        inputMode="decimal"
                         id="campo-precio-alquiler-mes"/>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="campo-descripcion-de-la-vivienda" className="block font-semibold text-slate-700 mb-1">Descripción de la Vivienda</label>
                    <textarea
                      rows={3}
                      placeholder="Añade detalles sobre la propiedad, reformas, estado, equipamiento..."
                      value={editDescripcion}
                      onChange={(e) => setEditDescripcion(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs text-slate-800"

                       id="campo-descripcion-de-la-vivienda"/>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="campo-habitaciones" className="block font-semibold text-slate-700 mb-1">Habitaciones</label>
                      <input
                        type="number"
                        min="1"
                        value={editHabitaciones}
                        onChange={(e) => setEditHabitaciones(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-habitaciones"/>
                    </div>
                    <div>
                      <label htmlFor="campo-banos" className="block font-semibold text-slate-700 mb-1">Baños</label>
                      <input
                        type="number"
                        min="1"
                        value={editBanos}
                        onChange={(e) => setEditBanos(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-banos"/>
                    </div>
                    <div>
                      <label htmlFor="campo-superficie-m2" className="block font-semibold text-slate-700 mb-1">Superficie (m²)</label>
                      <input
                        type="number"
                        min="10"
                        value={editSuperficie}
                        onChange={(e) => setEditSuperficie(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-superficie-m2"/>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label htmlFor="campo-fianza-meses" className="block font-semibold text-slate-700 mb-1">Fianza (Meses)</label>
                      <input
                        type="number"
                        min="0"
                        max="6"
                        value={editFianza}
                        onChange={(e) => setEditFianza(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-fianza-meses"/>
                    </div>
                    <div>
                      <label htmlFor="campo-estado" className="block font-semibold text-slate-700 mb-1">Estado</label>
                      <select
                        value={editEstado}
                        onChange={(e) => setEditEstado(e.target.value as 'disponible' | 'alquilado')}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"

                         id="campo-estado">
                        <option value="disponible">Disponible</option>
                        <option value="alquilado">Alquilado</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="campo-modalidad" className="block font-semibold text-slate-700 mb-1">Modalidad</label>
                      <select
                        value={editModalidadAlquiler}
                        onChange={(e) => setEditModalidadAlquiler(e.target.value as 'completo' | 'habitaciones')}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"

                         id="campo-modalidad">
                        <option value="completo">Completo</option>
                        <option value="habitaciones">Por Habitaciones</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : editTab === 'fiscal' ? (
                /* FISCAL TAB */
                <div className="space-y-4">
                  {/* Property Data */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="campo-referencia-catastral" className="block font-semibold text-slate-700 mb-1">Referencia Catastral</label>
                      <input
                        type="text"
                        placeholder="Ej. 9876543VK4797S0001TR (20 caracteres)"
                        value={editReferenciaCatastral}
                        onChange={(e) => setEditReferenciaCatastral(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-900"

                         id="campo-referencia-catastral"/>
                    </div>
                    <div>
                      <label htmlFor="campo-codigo-postal" className="block font-semibold text-slate-700 mb-1">Código Postal</label>
                      <input
                        type="text"
                        placeholder="Ej. 28001"
                        value={editCodigoPostal}
                        onChange={(e) => setEditCodigoPostal(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-900"

                         id="campo-codigo-postal"/>
                    </div>
                  </div>

                  {/* Datos patrimoniales y base de amortización IRPF */}
                  <div className="p-3.5 bg-emerald-50/40 border border-emerald-200 rounded-xl space-y-2.5">
                    <label className="block font-semibold text-emerald-900 text-xs">
                      Datos patrimoniales y base de amortización
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div>
                        <label htmlFor="campo-valor-adquisicion" className="block text-[10px] font-semibold text-slate-600 mb-1">Compra (€)</label>
                        <input
                          id="campo-valor-adquisicion"
                          type="number"
                          min="0"
                          step="100"
                          inputMode="decimal"
                          placeholder="Ej. 120000"
                          value={editValorAdquisicion}
                          onChange={(e) => setEditValorAdquisicion(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="campo-gastos-compra" className="block text-[10px] font-semibold text-slate-600 mb-1">Gastos compra (€)</label>
                        <input
                          id="campo-gastos-compra"
                          type="number"
                          min="0"
                          step="100"
                          inputMode="decimal"
                          placeholder="ITP, notaría..."
                          value={editGastosCompra}
                          onChange={(e) => setEditGastosCompra(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="campo-pct-suelo" className="block text-[10px] font-semibold text-slate-600 mb-1">% suelo (IRPF)</label>
                        <input
                          id="campo-pct-suelo"
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          inputMode="decimal"
                          placeholder="Ej. 25"
                          value={editPorcentajeSuelo}
                          onChange={(e) => setEditPorcentajeSuelo(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="campo-valoracion-estimada" className="block text-[10px] font-semibold text-slate-600 mb-1">Valor actual (€)</label>
                        <input
                          id="campo-valoracion-estimada"
                          type="number"
                          min="0"
                          step="100"
                          inputMode="decimal"
                          placeholder="Ej. 170000"
                          value={editValoracionEstimada}
                          onChange={(e) => setEditValoracionEstimada(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label htmlFor="campo-fecha-adquisicion" className="block text-[10px] font-semibold text-slate-600 mb-1">Fecha compra</label>
                        <input
                          id="campo-fecha-adquisicion"
                          type="date"
                          value={editFechaAdquisicion}
                          onChange={(e) => setEditFechaAdquisicion(e.target.value)}
                          className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-emerald-800/90 pt-1">
                      Para leer estos valores automáticamente desde un recibo de IBI, ve a <strong>Gastos</strong> (o <strong>Ingresos y Gastos</strong>), selecciona categoría <strong>IBI</strong> y sube el PDF o foto del recibo.
                    </p>
                  </div>

                  {/* FASE 3.5.1 — Detalle catastral para la valoración */}
                  <div className="p-3.5 bg-indigo-50/40 border border-indigo-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="block font-semibold text-indigo-900 text-xs flex items-center gap-1.5">
                        <Landmark className="w-4 h-4 text-indigo-600" />
                        <span>Datos catastrales (la IA de precio los usa para comparar viviendas de las mismas características y zona)</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleConsultarCatastro}
                        disabled={catastroConsultando}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-300 rounded-lg hover:bg-indigo-50 disabled:opacity-60"
                      >
                        {catastroConsultando ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                        Validar con Catastro
                      </button>
                    </div>
                    {catastroAviso && (
                      <p className={`text-[11px] rounded-lg px-2 py-1 ${catastroAviso.tipo === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>
                        {catastroAviso.texto}
                      </p>
                    )}
                    {editCatastro.direccionCatastral && (
                      <p className="text-[11px] text-indigo-900/80">
                        Domicilio Catastro: <b>{editCatastro.direccionCatastral}</b>
                        {editCatastro.latitud && editCatastro.longitud ? ` (${editCatastro.latitud.toFixed(5)}, ${editCatastro.longitud.toFixed(5)})` : ''}
                      </p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">Año construcción</label>
                        <input
                          type="number"
                          placeholder="Ej. 1985"
                          value={editCatastro.anioConstruccion ?? ''}
                          onChange={(e) => setEditCatastro((p) => ({ ...p, anioConstruccion: e.target.value === '' ? undefined : Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"

                          inputMode="decimal"/>
                      </div>
                      <div>
                        <label htmlFor="campo-m2-catastrales" className="block text-[10px] font-semibold text-slate-500 mb-1">m² catastrales</label>
                        <input
                          type="number"
                          placeholder="Ej. 92"
                          value={editCatastro.superficieCatastralConstruida ?? ''}
                          onChange={(e) => setEditCatastro((p) => ({ ...p, superficieCatastralConstruida: e.target.value === '' ? undefined : Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"

                          inputMode="decimal"
                           id="campo-m2-catastrales"/>
                      </div>
                      <div>
                        <label htmlFor="campo-valor-catastral" className="block text-[10px] font-semibold text-slate-500 mb-1">Valor catastral (€)</label>
                        <input
                          type="number"
                          placeholder="Del IBI"
                          value={editCatastro.valorCatastral ?? ''}
                          onChange={(e) => setEditCatastro((p) => ({ ...p, valorCatastral: e.target.value === '' ? undefined : Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                          inputMode="decimal"
                          id="campo-valor-catastral"
                        />
                      </div>
                      <div>
                        <label htmlFor="campo-valor-suelo" className="block text-[10px] font-semibold text-slate-500 mb-1">Valor suelo (€)</label>
                        <input
                          id="campo-valor-suelo"
                          type="number"
                          inputMode="decimal"
                          placeholder="Del IBI"
                          value={editCatastro.valorSuelo ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? undefined : Number(e.target.value);
                            setEditCatastro((p) => ({ ...p, valorSuelo: val }));
                            if (val !== undefined && editCatastro.valorCatastral && editCatastro.valorCatastral > 0) {
                              setEditPorcentajeSuelo(String(Math.round((val / editCatastro.valorCatastral) * 10000) / 100));
                            }
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="campo-valor-construccion" className="block text-[10px] font-semibold text-slate-500 mb-1">Valor construcción (€)</label>
                        <input
                          id="campo-valor-construccion"
                          type="number"
                          inputMode="decimal"
                          placeholder="Del IBI"
                          value={editCatastro.valorConstruccion ?? ''}
                          onChange={(e) => setEditCatastro((p) => ({ ...p, valorConstruccion: e.target.value === '' ? undefined : Number(e.target.value) }))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="campo-planta" className="block text-[10px] font-semibold text-slate-500 mb-1">Planta</label>
                        <input
                          type="text"
                          placeholder="Ej. 3º"
                          value={editCatastro.planta ?? ''}
                          onChange={(e) => setEditCatastro((p) => ({ ...p, planta: e.target.value }))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"

                           id="campo-planta"/>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      El Catastro no publica por servicio abierto la superficie, el año ni el valor catastral (sólo localiza la
                      referencia); transcríbelos del IBI o la Sede Electrónica. El valor catastral es administrativo y nunca
                      se usa como valor de mercado.
                    </p>
                  </div>

                  {/* IBAN Selection / Input */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1.5">
                        <Landmark className="w-4 h-4 text-emerald-600" />
                        <span>Cuenta Bancaria / IBAN para Cobro de Renta</span>
                      </label>
                    </div>

                    {editSelectedPropId && (() => {
                      const selProp = propietarios.find((p) => p.id === editSelectedPropId);
                      const cuentas = selProp?.cuentasBancarias || [];
                      if (cuentas.length > 0) {
                        return (
                          <div className="space-y-2">
                            <select
                              value={editSelectedCuentaId}
                              onChange={(e) => handleSelectEditCuenta(e.target.value)}
                              className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500"
                            >
                              {cuentas.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.alias ? `${c.alias} - ` : ''}{c.banco || 'Banco'} ({c.iban}) {c.esPrincipal ? '★ [Principal]' : ''}
                                </option>
                              ))}
                              <option value="custom">-- Introducir otro IBAN manualmente --</option>
                            </select>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    <input
                      type="text"
                      placeholder="ESXX XXXX XXXX XXXX XXXX XXXX"
                      value={editIbanCobro}
                      onChange={(e) => {
                        setEditIbanCobro(e.target.value);
                        setEditSelectedCuentaId('custom');
                      }}
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Certificado Eficiencia Energética</label>
                      <input
                        type="text"
                        placeholder="Ej. Calificación E (145 kWh/m² año)"
                        value={editCertificadoEnergetico}
                        onChange={(e) => setEditCertificadoEnergetico(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="campo-no-registro-de-la-propiedad-opcional" className="block font-semibold text-slate-700 mb-1">Nº Registro de la Propiedad (Opcional)</label>
                      <input
                        type="text"
                        placeholder="Ej. Registro nº 12 de Madrid, Tomo 1420, Finca 45120"
                        value={editNumeroRegistroPropiedad}
                        onChange={(e) => setEditNumeroRegistroPropiedad(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs text-slate-900"

                         id="campo-no-registro-de-la-propiedad-opcional"/>
                    </div>
                  </div>

                  {/* TITULAR DEL INMUEBLE — SÓLO fichas existentes (N-TITULARES).
                      Aquí no se teclean datos de personas ni se crea un «segundo propietario»:
                      la relación se declara seleccionando titulares y se gestiona en el
                      apartado «Titulares». Los datos fiscales se leen de la ficha. */}
                  <div className="pt-3 border-t border-slate-200 space-y-3" data-testid="edicion-titular">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1 text-indigo-700">
                        <User className="w-4 h-4 text-indigo-600" />
                        Titular del inmueble
                      </h4>
                      <span className="text-[11px] text-slate-500">La ficha se edita en Propietarios/Titulares</span>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={editBusquedaTitular}
                        onChange={(e) => setEditBusquedaTitular(e.target.value)}
                        placeholder="Buscar titular por nombre, NIF o ciudad…"
                        aria-label="Buscar titular"
                        data-testid="buscar-titular-edicion"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>

                    <select
                      value={editSelectedPropId}
                      onChange={(e) => handleSelectEditPropietario(e.target.value)}
                      aria-label="Titular del inmueble"
                      data-testid="select-titular-edicion"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">-- Sin titular asignado (ficha heredada) --</option>
                      {(() => {
                        const visibles = filtrarTitularesLocales(propietarios, editBusquedaTitular);
                        const seleccionado = propietarios.find((p) => p.id === editSelectedPropId);
                        const opciones = seleccionado && !visibles.some((p) => p.id === seleccionado.id)
                          ? [seleccionado, ...visibles]
                          : visibles;
                        return opciones.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre} ({p.nifCif})
                          </option>
                        ));
                      })()}
                    </select>

                    {(() => {
                      const selected = propietarios.find((p) => p.id === editSelectedPropId);
                      if (!selected) return null;
                      const r = resumenTitular(selected);
                      return (
                        <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs space-y-1" data-testid="resumen-titular-edicion">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{r.nombre}</span>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">{r.nifCif}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 truncate">
                            {r.etiquetaTipo}{r.domicilioFiscal ? ` · ${r.domicilioFiscal}` : ''}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Datos leídos de su ficha: guardar el inmueble no modifica al titular.
                          </p>
                        </div>
                      );
                    })()}

                    {(() => {
                      const legado = legadoEdicion;
                      const conSegundo = Boolean(inmuebleToEdit?.datosFiscales?.segundoPropietario);
                      if (!legado.tieneLegado && !conSegundo) return null;
                      return (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1" data-testid="legado-titularidad">
                          <strong className="block">Datos heredados del modelo anterior (se conservan)</strong>
                          {conSegundo && inmuebleToEdit?.datosFiscales?.segundoPropietario && (
                            <p>
                              Cotitular guardado: <b>{inmuebleToEdit.datosFiscales.segundoPropietario.nombre}</b>
                              {inmuebleToEdit.datosFiscales.segundoPropietario.nifDni ? ` (${inmuebleToEdit.datosFiscales.segundoPropietario.nifDni})` : ''}
                              {legado.segundoConFicha ? ' · con ficha de titular' : ' · sin ficha de titular'}
                            </p>
                          )}
                          <p>{legado.mensaje || 'Este inmueble conserva datos del modelo binario anterior; no se modifican ni se borran.'}</p>
                          {legado.principalSinFicha && (
                            <p className="font-semibold" data-testid="aviso-titular-inexistente-edicion">
                              {MENSAJE_TITULAR_NO_EXISTE_SECCION}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                <div className="space-y-3" data-testid="edicion-titulares">
                  {inmuebleToEdit && (
                    <PanelTitularidadesInmueble
                      inmueble={inmuebleToEdit}
                      titulares={propietarios}
                      // El PROPIETARIO elige directamente entre SUS titulares (los de su ámbito), todos, sin
                      // depender de la búsqueda de servidor; la administración mantiene la búsqueda de siempre.
                      candidatosLocales={currentUser?.tipoPerfil === 'PROPIETARIO' ? propietarios : undefined}
                      puedeLeer={puedoLeerTitularidadesDe(inmuebleToEdit)}
                      puedeGestionar={puedoEscribirTitularidadesDe(inmuebleToEdit)}
                      puedeCambiarPrincipal={puedoEscribirTitularidadesDe(inmuebleToEdit)}
                      actor={actorTitularidades}
                    />
                  )}
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = inmuebleToEdit;
                    setInmuebleToEdit(null);
                    if (target) setGestionImagenesInmueble(target);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4 text-blue-600" />
                  <span>Fotos</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInmuebleToEdit(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Property Modal Dialog */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div ref={dialogoAlta.refDialogo} {...dialogoAlta.propsDialogo} className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 my-auto">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white shrink-0">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-base">Añadir Nuevo Inmueble & Apartado Fiscal</h3>
              </div>
              <button
                aria-label="Cerrar"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-3 gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setNewTab('general')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  newTab === 'general'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Datos Generales y Vivienda</span>
              </button>
              <button
                type="button"
                onClick={() => setNewTab('fiscal')}
                className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                  newTab === 'fiscal'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileCheck2 className="w-4 h-4" />
                <span>Apartado Fiscal & Arrendador (Opcional)</span>
              </button>
            </div>

            <form onSubmit={handleCreateInmuebleSubmit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {newTab === 'general' ? (
                <>
                  <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-200/80 text-xs text-blue-900 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-blue-950">
                      <Building2 className="w-4 h-4 text-blue-600" />
                      <span>Registro de Inmueble Físico Permanente</span>
                    </div>
                    <p className="text-[11px] text-blue-800">
                      El inmueble es la entidad física permanente. Toda su historia (contratos, inquilinos sucesivos, precios y modalidades) se conservará bajo su mismo ID único.
                    </p>
                  </div>

                  {/* UX-4: errores junto a los campos + resumen del formulario. */}
                  {(erroresAlta.general || hayErrores(erroresAlta)) && (
                    <ResumenErrores mensaje={erroresAlta.general ?? resumenErrores(erroresAlta)} />
                  )}
                  {erroresTitularidad.length > 0 && <ResumenErrores mensaje={erroresTitularidad.join(' ')} />}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="campo-direccion-del-inmueble-2" className="block font-semibold text-slate-700 mb-1">Dirección del Inmueble *</label>
                      <input
                        type="text"
                        required
                        aria-required
                        aria-invalid={Boolean(erroresAlta.direccion)}
                        placeholder="Ej. Calle Gran Vía 42, 3ºB"
                        value={newDireccion}
                        onChange={(e) => setNewDireccion(e.target.value)}
                        className={claseEntrada(erroresAlta.direccion)}

                        aria-describedby="error-direccion-2"
                         id="campo-direccion-del-inmueble-2"/>
                      <ErrorCampo id="error-direccion-2" mensaje={erroresAlta.direccion} />
                    </div>
                    <div>
                      <label htmlFor="campo-id-fisico-opcional" className="block font-semibold text-slate-700 mb-1">ID Físico (Opcional)</label>
                      <input
                        type="text"
                        placeholder="Auto (inm-...)"
                        value={newIdPersonalizado}
                        onChange={(e) => setNewIdPersonalizado(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-blue-500"
                        title="Identificador físico permanente opcional. Si se deja vacío se genera automáticamente."

                         id="campo-id-fisico-opcional"/>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="campo-ciudad-2" className="block font-semibold text-slate-700 mb-1">Ciudad *</label>
                      <input
                        type="text"
                        required
                        aria-required
                        aria-invalid={Boolean(erroresAlta.ciudad)}
                        placeholder="Ej. Madrid"
                        value={newCiudad}
                        onChange={(e) => setNewCiudad(e.target.value)}
                        className={claseEntrada(erroresAlta.ciudad)}

                        aria-describedby="error-ciudad-2"
                         id="campo-ciudad-2"/>
                      <ErrorCampo id="error-ciudad-2" mensaje={erroresAlta.ciudad} />
                    </div>
                    <div>
                      <label htmlFor="campo-precio-alquiler-mes-2" className="block font-semibold text-slate-700 mb-1">Precio Alquiler (€/mes) *</label>
                      <input
                        type="number"
                        required
                        aria-required
                        aria-invalid={Boolean(erroresAlta.precioAlquiler)}
                        min="100"
                        value={newPrecio}
                        onChange={(e) => setNewPrecio(Number(e.target.value))}
                        className={`${claseEntrada(erroresAlta.precioAlquiler)} font-bold text-blue-700`}

                        aria-describedby="error-precioalquiler"
                        inputMode="decimal"
                         id="campo-precio-alquiler-mes-2"/>
                      <ErrorCampo id="error-precioalquiler" mensaje={erroresAlta.precioAlquiler} />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="campo-descripcion-de-la-vivienda-2" className="block font-semibold text-slate-700 mb-1">Descripción de la Vivienda</label>
                    <textarea
                      rows={2}
                      placeholder="Detalles sobre la propiedad, equipamiento, zona..."
                      value={newDescripcion}
                      onChange={(e) => setNewDescripcion(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs text-slate-800"

                       id="campo-descripcion-de-la-vivienda-2"/>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="campo-habitaciones-2" className="block font-semibold text-slate-700 mb-1">Habitaciones</label>
                      <input
                        type="number"
                        min="1"
                        value={newHabitaciones}
                        onChange={(e) => setNewHabitaciones(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-habitaciones-2"/>
                    </div>
                    <div>
                      <label htmlFor="campo-banos-2" className="block font-semibold text-slate-700 mb-1">Baños</label>
                      <input
                        type="number"
                        min="1"
                        value={newBanos}
                        onChange={(e) => setNewBanos(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-banos-2"/>
                    </div>
                    <div>
                      <label htmlFor="campo-superficie-m2-2" className="block font-semibold text-slate-700 mb-1">Superficie (m²)</label>
                      <input
                        type="number"
                        min="10"
                        value={newSuperficie}
                        onChange={(e) => setNewSuperficie(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-superficie-m2-2"/>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label htmlFor="campo-fianza-meses-2" className="block font-semibold text-slate-700 mb-1">Fianza (Meses)</label>
                      <input
                        type="number"
                        min="0"
                        max="6"
                        value={newFianza}
                        onChange={(e) => setNewFianza(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                        inputMode="decimal"
                         id="campo-fianza-meses-2"/>
                    </div>
                    <div>
                      <label htmlFor="campo-estado-inicial" className="block font-semibold text-slate-700 mb-1">Estado Inicial</label>
                      <select
                        value={newEstado}
                        onChange={(e) => setNewEstado(e.target.value as 'disponible' | 'alquilado')}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                         id="campo-estado-inicial">
                        <option value="disponible">Disponible</option>
                        <option value="alquilado">Alquilado</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="campo-modalidad-2" className="block font-semibold text-slate-700 mb-1">Modalidad</label>
                      <select
                        value={newModalidadAlquiler}
                        onChange={(e) => setNewModalidadAlquiler(e.target.value as 'completo' | 'habitaciones')}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"

                         id="campo-modalidad-2">
                        <option value="completo">Completo</option>
                        <option value="habitaciones">Por Habitaciones</option>
                      </select>
                    </div>
                  </div>

                  {/* Property Image Upload Section */}
                  <div className="pt-2">
                    <label className="block font-semibold text-slate-700 mb-1.5">Fotografía de la Vivienda</label>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
                      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setTabImagen('archivo')}
                          className={`px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 ${
                            tabImagen === 'archivo' ? 'bg-white text-blue-600 shadow-2xs font-bold' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Subir archivo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTabImagen('url')}
                          className={`px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 ${
                            tabImagen === 'url' ? 'bg-white text-blue-600 shadow-2xs font-bold' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>URL de imagen</span>
                        </button>
                      </div>

                      {tabImagen === 'archivo' ? (
                        <div>
                          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-4 cursor-pointer bg-white transition-colors">
                            <Upload className="w-6 h-6 text-slate-400 mb-1" />
                            <span className="text-xs font-semibold text-slate-700">Seleccionar foto de tu dispositivo</span>
                            <span className="text-[10px] text-slate-400 mt-0.5">JPG, PNG, WebP</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleImageFileChange}
                              className="hidden"
                            />
                          </label>
                        </div>
                      ) : (
                        <div>
                          <input
                            type="url"
                            placeholder="https://ejemplo.com/fotografia.jpg"
                            value={newImagenUrl}
                            onChange={(e) => setNewImagenUrl(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      )}

                      {/* Image Preview or AI Notice */}
                      {(newImagenPreview || newImagenUrl.trim()) ? (
                        <div className="relative h-32 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                          <img
                            src={newImagenPreview || newImagenUrl.trim()}
                            alt="Vista previa"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setNewImagenPreview(null);
                              setNewImagenUrl('');
                            }}
                            className="absolute top-2 right-2 p-1.5 bg-slate-900/80 hover:bg-rose-600 text-white rounded-full transition-colors shadow-sm"
                            title="Quitar foto"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <div className="absolute bottom-2 left-2 px-2.5 py-0.5 bg-emerald-600 text-white text-[10px] font-bold rounded-md shadow-2xs flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Foto propia adjuntada</span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-amber-50 border border-amber-200/80 rounded-xl flex items-start gap-2 text-[11px] text-amber-800">
                          <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>Si no adjuntas una foto propia, se asignará automáticamente una imagen de muestra etiquetada como <strong>"Generada con IA"</strong>.</span>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                /* NEW PROPERTY FISCAL TAB */
                <div className="space-y-4">
                  {/* AUDITORÍA UX PROPIETARIO: la guardia de titularidad propia falla
                      con la pestaña fiscal activa — el aviso debe verse también aquí. */}
                  {erroresTitularidad.length > 0 && <ResumenErrores mensaje={erroresTitularidad.join(' ')} />}
                  {/* Propietario Selector Card */}
                  <div className="p-3.5 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-blue-700" />
                        <span className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                          Titular principal del inmueble
                        </span>
                      </div>
                      {onNavigateToPropietarios && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddModal(false);
                            onNavigateToPropietarios();
                          }}
                          className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 underline flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          {/* Mismo texto para todos los perfiles que pueden crear titulares (también el PROPIETARIO:
                              crea los suyos, sin tope, en su ámbito). Nunca remite a nadie más. */}
                          <span>Crear titular en Propietarios/Titulares</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={newBusquedaTitular}
                          onChange={(e) => setNewBusquedaTitular(e.target.value)}
                          placeholder="Buscar titular por nombre, NIF o ciudad…"
                          aria-label="Buscar titular"
                          data-testid="buscar-titular-alta"
                          className="w-full pl-9 pr-3 py-2 bg-white border border-blue-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <select
                        value={newSelectedPropId}
                        onChange={(e) => handleSelectNewPropietario(e.target.value)}
                        aria-label="Titular principal"
                        data-testid="select-titular-principal"
                        className="w-full px-3.5 py-2.5 bg-white border border-blue-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 shadow-2xs"
                      >
                        <option value="">-- Selecciona un titular existente --</option>
                        {(() => {
                          // El titular principal de un PROPIETARIO es SIEMPRE su ficha propia (las Rules de
                          // `inmuebles` exigen su propietarioId): ofrecerle como principal a un titular de su
                          // ámbito sería una opción que siempre se rechaza. Esos titulares se asignan como
                          // «Otros titulares del inmueble» (sin límite de número), justo debajo.
                          const candidatosPrincipal =
                            currentUser?.tipoPerfil === 'PROPIETARIO' && currentUser.propietarioId
                              ? propietarios.filter((p) => p.id === currentUser.propietarioId)
                              : propietarios;
                          const visibles = filtrarTitularesLocales(candidatosPrincipal, newBusquedaTitular);
                          const seleccionado = propietarios.find((p) => p.id === newSelectedPropId);
                          const opciones = seleccionado && !visibles.some((p) => p.id === seleccionado.id)
                            ? [seleccionado, ...visibles]
                            : visibles;
                          return opciones.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nombre} ({p.nifCif}) — {p.cuentasBancarias.length} cuenta(s) bancaria(s)
                            </option>
                          ));
                        })()}
                      </select>
                      <p className="text-[11px] text-blue-800/80">
                        El inmueble se relaciona con titulares que ya existen: al elegirlo se leen sus datos fiscales y su
                        cuenta bancaria. Este formulario no crea ni modifica la ficha del titular.
                      </p>
                    </div>

                    {/* Ficha del titular elegido: SÓLO LECTURA. Los datos fiscales se leen
                        de su ficha; editarlos es cosa de Propietarios/Titulares. */}
                    {newSelectedPropId && (() => {
                      const selectedProp = propietarios.find((p) => p.id === newSelectedPropId);
                      if (!selectedProp) return null;
                      const r = resumenTitular(selectedProp);
                      return (
                        <div className="p-2.5 bg-white/90 border border-blue-200/80 rounded-lg text-xs space-y-1" data-testid="ficha-titular-principal">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{r.nombre}</span>
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-mono text-[10px] font-bold">
                              {r.nifCif}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 truncate">
                            {r.etiquetaTipo}{r.domicilioFiscal ? ` · ${r.domicilioFiscal}` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {[r.telefono, r.email].filter(Boolean).join(' · ') || 'Sin datos de contacto en la ficha'}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Datos leídos de su ficha. Se actualizan desde Propietarios/Titulares.
                          </p>
                        </div>
                      );
                    })()}

                    {/* N-TITULARES — otros titulares del inmueble: SÓLO titulares que ya existen.
                        El alta no crea personas: si falta alguien, se crea antes y se asigna aquí. */}
                    <div className="pt-2 border-t border-blue-200/70 space-y-2" data-testid="alta-titulares-adicionales">
                      <div className="text-xs font-bold text-blue-950 uppercase tracking-wider">
                        Otros titulares del inmueble (opcional)
                      </div>
                      {(() => {
                        const otros = propietarios.filter((p) => p.id !== newSelectedPropId);
                        // La búsqueda del alta también filtra los titulares adicionales.
                        const candidatos = filtrarTitularesLocales(otros, newBusquedaTitular);
                        if (otros.length === 0) {
                          return (
                            <p className="text-[11px] text-blue-800/80">
                              No hay otros titulares registrados que puedas asignar a este inmueble.
                            </p>
                          );
                        }
                        if (candidatos.length === 0) {
                          return (
                            <p className="text-[11px] text-blue-800/80">
                              Ningún titular coincide con «{newBusquedaTitular.trim()}».
                            </p>
                          );
                        }
                        return (
                          <>
                            {!newSelectedPropId && (
                              <p className="text-[11px] text-blue-800/80">
                                Selecciona primero el titular principal para poder añadir otros titulares.
                              </p>
                            )}
                            <ul className="space-y-1 max-h-40 overflow-y-auto pr-1" aria-label="Otros titulares registrados">
                              {candidatos.map((p) => (
                                <li key={p.id}>
                                  <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      disabled={!newSelectedPropId}
                                      checked={newTitularesAdicionalesIds.includes(p.id)}
                                      onChange={() => toggleTitularAdicional(p.id)}
                                      className="w-4 h-4 rounded text-indigo-600"
                                    />
                                    <span>{p.nombre} ({p.nifCif})</span>
                                  </label>
                                </li>
                              ))}
                            </ul>
                          </>
                        );
                      })()}
                      {newSelectedPropId && newTitularesAdicionalesIds.length > 0 && (() => {
                        const nombreDe = (id: string) => propietarios.find((p) => p.id === id)?.nombre || id;
                        const [secundario, ...otros] = newTitularesAdicionalesIds;
                        return (
                          <p className="text-[11px] text-slate-700" data-testid="alta-resumen-titulares">
                            <strong>Titulares:</strong> principal {nombreDe(newSelectedPropId)} · secundario {nombreDe(secundario)}
                            {otros.length > 0 ? ` · otros: ${otros.map(nombreDe).join(', ')}` : ''}
                          </p>
                        );
                      })()}
                      <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900" role="note">
                        <strong className="block">¿No encuentras al titular?</strong>
                        <p data-testid="aviso-titular-inexistente">{MENSAJE_TITULAR_INEXISTENTE}</p>
                        {onNavigateToPropietarios && (
                          <button
                            type="button"
                            data-testid="ir-a-titulares-desde-aviso"
                            onClick={() => {
                              setShowAddModal(false);
                              onNavigateToPropietarios();
                            }}
                            className="mt-1.5 inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900 underline"
                          >
                            Abrir Propietarios/Titulares
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Property Data */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Referencia Catastral</label>
                      <input
                        type="text"
                        placeholder="Ej. 9876543VK4797S0001TR (20 caracteres)"
                        value={newReferenciaCatastral}
                        onChange={(e) => setNewReferenciaCatastral(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="campo-codigo-postal-2" className="block font-semibold text-slate-700 mb-1">Código Postal</label>
                      <input
                        type="text"
                        placeholder="Ej. 28001"
                        value={newCodigoPostal}
                        onChange={(e) => setNewCodigoPostal(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-900"

                         id="campo-codigo-postal-2"/>
                    </div>
                  </div>

                  {/* IBAN Selection / Input */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block font-semibold text-slate-800 text-xs flex items-center gap-1.5">
                        <Landmark className="w-4 h-4 text-emerald-600" />
                        <span>Cuenta Bancaria / IBAN para Cobro de Renta</span>
                      </label>
                    </div>

                    {newSelectedPropId && (() => {
                      const selProp = propietarios.find((p) => p.id === newSelectedPropId);
                      const cuentas = selProp?.cuentasBancarias || [];
                      if (cuentas.length > 0) {
                        return (
                          <div className="space-y-2">
                            <select
                              value={newSelectedCuentaId}
                              onChange={(e) => handleSelectNewCuenta(e.target.value)}
                              className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500"
                            >
                              {cuentas.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.alias ? `${c.alias} - ` : ''}{c.banco || 'Banco'} ({c.iban}) {c.esPrincipal ? '★ [Principal]' : ''}
                                </option>
                              ))}
                              <option value="custom">-- Introducir otro IBAN manualmente --</option>
                            </select>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    <input
                      type="text"
                      placeholder="ESXX XXXX XXXX XXXX XXXX XXXX"
                      value={newIbanCobro}
                      onChange={(e) => {
                        setNewIbanCobro(e.target.value);
                        setNewSelectedCuentaId('custom');
                      }}
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono text-xs text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Certificado Eficiencia Energética</label>
                      <input
                        type="text"
                        placeholder="Ej. Calificación E (145 kWh/m² año)"
                        value={newCertificadoEnergetico}
                        onChange={(e) => setNewCertificadoEnergetico(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="campo-no-registro-de-la-propiedad-opcional-2" className="block font-semibold text-slate-700 mb-1">Nº Registro de la Propiedad (Opcional)</label>
                      <input
                        type="text"
                        placeholder="Ej. Registro nº 12 de Madrid, Tomo 1420, Finca 45120"
                        value={newNumeroRegistroPropiedad}
                        onChange={(e) => setNewNumeroRegistroPropiedad(e.target.value)}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs text-slate-900"

                         id="campo-no-registro-de-la-propiedad-opcional-2"/>
                    </div>
                  </div>

                  {/* Los datos fiscales del titular NO se teclean aquí: se leen de su
                      ficha al asignarlo. Así editar el inmueble nunca modifica al titular. */}
                  <p className="text-[11px] text-slate-500 pt-3 border-t border-slate-200">
                    Los datos fiscales y de contacto del titular se toman de su ficha (Propietarios/Titulares) y no se
                    editan desde el inmueble.
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md"
                >
                  Guardar Inmueble
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Formalizar Nuevo Contrato Modal */}
      {showFormalizarNuevoContratoModal && selectedInmueble && onOpenFormalizarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div ref={dialogoFormalizar.refDialogo} {...dialogoFormalizar.propsDialogo} className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-indigo-400" />
                <h3 className="font-bold text-base">Formalizar Nuevo Contrato</h3>
              </div>
              <button
                aria-label="Cerrar"
                type="button"
                onClick={() => setShowFormalizarNuevoContratoModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl space-y-1">
                <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <span>Inmueble Físico Permanente</span>
                </div>
                <p className="text-indigo-800 text-[11px]">
                  <strong>{selectedInmueble.direccion}</strong> ({selectedInmueble.ciudad})
                  <span className="block font-mono text-indigo-600 mt-0.5">ID: {selectedInmueble.id}</span>
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Selecciona el Inquilino / Candidato *
                </label>
                {candidatos.length > 0 ? (
                  <select
                    value={selectedCandidatoParaContrato}
                    onChange={(e) => setSelectedCandidatoParaContrato(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Seleccionar candidato --</option>
                    {interestedCandidates.length > 0 && (
                      <optgroup label="Candidatos de este inmueble">
                        {interestedCandidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre} {c.dni ? `(${c.dni})` : ''} - Score: {c.puntuacionScoring || 0}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Todos los candidatos registrados">
                      {candidatos
                        .filter((c) => !interestedCandidates.some((ic) => ic.id === c.id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre} {c.dni ? `(${c.dni})` : ''}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                ) : (
                  <p className="text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200 text-[11px]">
                    No hay candidatos registrados en el sistema. Puedes crear uno primero en la sección de Candidatos o continuar con un candidato borrador.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFormalizarNuevoContratoModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-100 text-xs transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!selectedCandidatoParaContrato}
                  onClick={() => {
                    const cand = candidatos.find((c) => c.id === selectedCandidatoParaContrato);
                    if (cand) {
                      onOpenFormalizarModal(cand, selectedInmueble);
                      setShowFormalizarNuevoContratoModal(false);
                    }
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileSignature className="w-4 h-4" />
                  <span>Abrir Formalización de Contrato</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación de BAJA PATRIMONIAL (el inmueble y su histórico se conservan) */}
      <BajaInmuebleModal
        isOpen={!!inmuebleABaja}
        inmueble={inmuebleABaja}
        onConfirm={async (solicitud) => {
          if (!inmuebleABaja || !onBajaInmueble) return false;
          return onBajaInmueble(inmuebleABaja, solicitud);
        }}
        onCancel={() => setInmuebleABaja(null)}
      />

      {/* Image Management Modal */}
      {gestionImagenesInmueble && (
        <GestionImagenesModal
          isOpen={!!gestionImagenesInmueble}
          onClose={() => setGestionImagenesInmueble(null)}
          inmueble={gestionImagenesInmueble}
          onSaveInmueble={(updated) => {
            if (onUpdateInmueble) {
              onUpdateInmueble(updated);
              setGestionImagenesInmueble(updated);
            }
          }}
        />
      )}

      {/* View Agenda Modal */}
      {verAgendaInmueble && (
        <VerAgendaInmuebleModal
          inmueble={verAgendaInmueble}
          slots={slots}
          invitaciones={invitaciones}
          candidatos={candidatos}
          onClose={() => setVerAgendaInmueble(null)}
          onOpenConfigurarAgenda={onOpenConfigurarAgenda}
          onDeleteSlot={onDeleteSlot}
          onDeleteSlotsBatch={onDeleteSlotsBatch}
          onUpdateSlot={onUpdateSlot}
        />
      )}
      {/* Modal Registrar Cobro en Ficha de Inmueble */}
      {cobroToPay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div ref={dialogoCobro.refDialogo} {...dialogoCobro.propsDialogo} className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md max-h-[90vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <Banknote className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">Registrar Cobro: {cobroToPay.nombreMes}</h3>
              </div>
              <button
                aria-label="Cerrar"
                type="button"
                onClick={() => setCobroToPay(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePropertyCobro} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{cobroToPay.inquilinoNombre}</span>
                  <span className="font-mono text-xs font-bold text-slate-600">
                    Previsto: {cobroToPay.importePrevisto.toFixed(2)} €
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Fecha límite pactada: {cobroToPay.fechaVencimiento}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Importe Recibido (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={payImporte}
                    onChange={(e) => setPayImporte(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-sm font-bold text-slate-900"

                    inputMode="decimal"/>
                </div>
                <div>
                  <label htmlFor="campo-fecha-de-cobro" className="block font-semibold text-slate-700 mb-1">Fecha de Cobro *</label>
                  <input
                    type="date"
                    required
                    value={payFecha}
                    onChange={(e) => setPayFecha(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"

                     id="campo-fecha-de-cobro"/>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="campo-metodo-de-pago" className="block font-semibold text-slate-700 mb-1">Método de Pago</label>
                  <select
                    value={payMetodo}
                    onChange={(e) => setPayMetodo(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"

                     id="campo-metodo-de-pago">
                    <option value="transferencia">Transferencia Bancaria</option>
                    <option value="domiciliacion">Domiciliación</option>
                    <option value="bizum">Bizum</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="campo-estado-2" className="block font-semibold text-slate-700 mb-1">Estado</label>
                  <select
                    value={payEstado}
                    onChange={(e) => setPayEstado(e.target.value as EstadoCobroAlquiler)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"

                     id="campo-estado-2">
                    <option value="RECIBIDO">RECIBIDO</option>
                    <option value="VERIFICADO">VERIFICADO</option>
                    <option value="PENDIENTE">PENDIENTE</option>
                    <option value="RETRASADO">RETRASADO</option>
                    <option value="INCIDENCIA">INCIDENCIA</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="campo-justificante-pdf-o-imagen" className="block font-semibold text-slate-700 mb-1">Justificante (PDF o Imagen)</label>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setPayFile(e.target.files[0]);
                    }
                  }}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"

                   id="campo-justificante-pdf-o-imagen"/>
              </div>

              <div>
                <label htmlFor="campo-observaciones" className="block font-semibold text-slate-700 mb-1">Observaciones</label>
                <textarea
                  rows={2}
                  placeholder="Notas adicionales sobre el pago..."
                  value={payObservaciones}
                  onChange={(e) => setPayObservaciones(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"

                   id="campo-observaciones"/>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCobroToPay(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-100 text-xs transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPay}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Banknote className="w-4 h-4" />
                  <span>{isSubmittingPay ? 'Guardando...' : 'Guardar Cobro'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalGestionContrato && onSaveContrato && (
        <GestionContratoHistoricoModal
          modo={modalGestionContrato.modo}
          abierto={Boolean(modalGestionContrato)}
          onCerrar={() => setModalGestionContrato(null)}
          inmuebles={inmuebles}
          inmuebleIdInicial={modalGestionContrato.inmuebleId}
          contrato={modalGestionContrato.contrato}
          currentUser={currentUser}
          onGuardarContrato={onSaveContrato}
          onExito={(msg) => avisarOperacion({ tipo: 'exito', mensaje: msg })}
        />
      )}
    </div>
  );
};
