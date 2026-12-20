import React from 'react';
import { SectionType, UserProfile, GmailIntegracionConfig, UsuarioApp, EnlaceRegistro } from '../types';
import { Plus, Database, User, ShieldCheck, Mail, LogOut, CheckCircle2, Shield, Home, Wrench, Link2, Copy, Check, Search } from 'lucide-react';
// CAPA TRANSVERSAL §6 (Fase 1): ayuda contextual de la pantalla activa
import { ContextualHelp } from './experiencia/ContextualHelp';
import { AsistentePanel } from './experiencia/AsistentePanel';
import { NotificacionesBell, NotificacionAppItem } from './notifications/NotificacionesBell';
import type { CobroPeriodo } from '../types';
import type { AccionHost, ExperienceContext, ProveedorIA, ResultadoConsultaERP } from '../experiencia';

interface HeaderProps {
  activeSection: SectionType;
  userProfile: UserProfile;
  gmailConfig?: GmailIntegracionConfig;
  currentUser?: UsuarioApp;
  activeRegistrationLink?: EnlaceRegistro | null;
  onSelectSection: (section: SectionType) => void;
  onOpenAddCandidateModal?: () => void;
  onOpenAuthModal?: () => void;
  onLogout?: () => void;
  onConnectGoogle?: () => void;
  onDisconnectGoogle?: () => void;
  /** CAPA TRANSVERSAL §6: iniciar un tutorial desde la ayuda contextual. */
  onIniciarTutorial?: (tutorialId: string) => void;
  /** §6 F4: el host ejecuta la acción validada del asistente (navegar/tutorial). */
  onAccionAsistente?: (accion: Exclude<AccionHost, { tipo: 'NINGUNA' }>) => void;
  proveedorIA?: ProveedorIA;
  contextoIA?: ExperienceContext;
  onConsultarAsistente?: (accion: Extract<AccionHost, { tipo: 'CONSULTAR' }>) => Promise<ResultadoConsultaERP>;
  /** Secciones accesibles (route guard del host) para el asistente. */
  accessibleSections?: SectionType[];
  notificaciones?: NotificacionAppItem[];
  onConfirmarCobroBanco?: (cobro: CobroPeriodo) => Promise<void> | void;
  /** Buscador instantáneo «¿Qué quieres hacer?» (solo PROPIETARIO). */
  onOpenBuscador?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  userProfile,
  gmailConfig,
  currentUser,
  activeRegistrationLink,
  onSelectSection,
  onOpenAddCandidateModal,
  onOpenAuthModal,
  onLogout,
  onConnectGoogle,
  onDisconnectGoogle,
  onIniciarTutorial,
  onAccionAsistente,
  proveedorIA,
  contextoIA,
  onConsultarAsistente,
  accessibleSections,
  notificaciones = [],
  onConfirmarCobroBanco,
  onOpenBuscador,
}) => {
  const [copiedLink, setCopiedLink] = React.useState(false);

  const getSectionTitle = (section: SectionType) => {
    switch (section) {
      case 'dashboard':
        return { title: 'Panel Principal', subtitle: 'Resumen de tus viviendas, candidatos, alertas, cobros e impuestos' };
      case 'hub_viviendas':
        return { title: 'Mis Viviendas', subtitle: 'Catálogo de inmuebles, titulares, suministros e inversión' };
      case 'hub_economico':
        return { title: 'Dinero e Impuestos', subtitle: 'Ingresos, gastos, declaración IRPF, hipotecas e informes' };
      case 'hub_alquiler':
        return { title: 'Alquiler e Inquilinos', subtitle: 'Contratos activos e históricos, candidatos, visitas y seguros' };
      case 'hub_operaciones':
        return { title: 'Mantenimiento y Seguros', subtitle: 'Incidencias, reparaciones, pólizas y actas de entrada/salida' };
      case 'inicio':
        return { title: 'Inicio y Resumen General', subtitle: 'Panel de control de candidatos e inmuebles' };
      case 'inmuebles':
        return { title: 'Gestión de Inmuebles', subtitle: 'Listado de viviendas en alquiler' };
      case 'propietarios':
        return { title: 'Propietarios / Titulares', subtitle: 'Crea y edita titulares: datos personales, contacto, fiscales y cuentas IBAN' };
      case 'titulares':
        return { title: 'Propietarios / Titulares', subtitle: 'Crea y mantiene tus titulares: datos personales, de contacto y fiscales' };
      case 'preseleccionados':
        return { title: 'Visitas y Preselección', subtitle: 'Agenda de visitas a tus viviendas, citas y documentación' };
      case 'solicitudes':
        return { title: 'Solicitudes y Captura', subtitle: 'Enlaces públicos de inscripción para candidatos' };
      case 'candidatos':
        return { title: 'Listado de Candidatos', subtitle: 'Gestión, estado y filtro de solicitantes' };
      case 'nuevo_candidato':
        return { title: 'Añadir Nuevo Candidato', subtitle: 'Formulario de registro inicial de candidatos' };
      case 'cuestionario':
        return { title: 'Cuestionarios de Incidencias', subtitle: 'Preguntas y verificación de antecedentes' };
      case 'formalizacion':
        return { title: 'Formalización de Contrato LAU', subtitle: 'Generación de contratos, scoring y entrega de llaves' };
      case 'seguro_impago':
        return { title: 'Seguro de Impago & Aseguradoras', subtitle: 'SEAG, ARAG, Caser, Mutua de Propietarios y control de pólizas' };
      case 'analisis':
        return { title: 'Análisis IA de Candidatos', subtitle: 'Valoración de solvencia y documentación de solicitantes' };
      case 'administracion':
        return { title: 'Administración y Seguridad', subtitle: 'Usuarios, roles, módulos, invitaciones y auditoría' };
      case 'actas':
        return { title: 'Actas de Entrada y Salida', subtitle: 'Inventario, fotos de entrada y salida, firma digital e informe en PDF' };
      case 'operaciones':
        return { title: 'Mantenimiento y Operaciones', subtitle: 'Coordinación de incidencias, reparaciones, reformas y seguros' };
      case 'financiacion':
        return { title: 'Financiación e Hipotecas', subtitle: 'Préstamos, cuotas y calendario de amortización' };
      case 'inversion':
        return { title: 'Inversión y Valoración', subtitle: 'Calcula costes de compra, reforma, alquiler esperado y rentabilidad estimada' };
      case 'configuracion':
        return { title: 'Configuración del Sistema', subtitle: 'Preferencias, aseguradoras y conexión Google Workspace' };
      case 'datos':
        return { title: 'Importar / Exportar datos', subtitle: 'Carga o descarga tus datos (JSON, CSV y Excel) con vista previa antes de confirmar' };
      case 'cobros':
        return { title: 'Ingresos y Gastos', subtitle: 'Cobros de alquiler, IBI, comunidad, suministros, subidas de renta y contratos anteriores' };
      case 'gastos':
        return { title: 'Gastos e Impuestos', subtitle: 'Registro y control de gastos deducibles y amortizaciones' };
      case 'tesoreria':
        return { title: 'Mis Liquidaciones', subtitle: 'Estado de cuenta mensual, movimientos y neto transferido' };
      case 'conciliacion':
        return { title: 'Conciliación Bancaria', subtitle: 'Cruce de extractos bancarios con cobros y gastos registrados' };
      case 'facturacion':
        return { title: 'Facturación y Archivo', subtitle: 'Facturas y justificantes ordenados por ejercicio fiscal' };
      case 'fiscal':
        return { title: 'Fiscalidad IRPF', subtitle: 'Guía paso a paso para el Modelo 100 con datos de inquilinos y casillas' };
      case 'informes':
        return { title: 'Informes y Exportación', subtitle: 'Resúmenes de patrimonio, rentabilidad y exportación para tu asesor' };
      case 'polizas':
        return { title: 'Pólizas y Seguros', subtitle: 'Seguros de hogar e impago, coberturas y fechas de renovación' };
      case 'incidencias':
        return { title: 'Incidencias y Averías', subtitle: 'Seguimiento de partes, reparaciones y comunicación con profesionales' };
      case 'recomercializacion':
        return { title: 'Recomercializar', subtitle: 'Gestión de salida de inquilino y nueva puesta en alquiler' };
      case 'suministros':
        return { title: 'Suministros', subtitle: 'Luz, agua y gas: códigos CUPS, lecturas y consumos' };
      case 'ayuda':
        return { title: 'Centro de Ayuda', subtitle: 'Explicaciones por pantalla y tutoriales guiados según tu perfil' };
      default:
        return { title: 'Gestión de Alquileres', subtitle: 'Preselección de candidatos' };
    }
  };

  const { title, subtitle } = getSectionTitle(activeSection);

  const handleCopyRegistrationLink = () => {
    if (!activeRegistrationLink) return;
    const url = `${window.location.origin}?registro=${activeRegistrationLink.token}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <header className="hidden md:flex items-center justify-between px-8 py-5 bg-white border-b border-slate-200/80 sticky top-0 z-20">
      <div>
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400 mb-1">
          <span>RentSelect</span>
          <span>/</span>
          <span className="text-slate-600">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h2>
          {currentUser && (
            <ContextualHelp
              usuario={currentUser}
              section={activeSection}
              onAbrirCentro={() => onSelectSection('ayuda')}
              onIniciarTutorial={onIniciarTutorial}
              contexto={contextoIA}
            />
          )}
          {currentUser && onAccionAsistente && (
            <AsistentePanel usuario={currentUser} section={activeSection} contexto={contextoIA} accessibleSections={accessibleSections} proveedor={proveedorIA} onAccion={onAccionAsistente} onConsultar={onConsultarAsistente} />
          )}
        </div>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>

      <div className="flex items-center gap-3">
        {/* Buscador instantáneo «¿Qué quieres hacer?» */}
        {onOpenBuscador && (
          <button
            type="button"
            onClick={onOpenBuscador}
            className="flex items-center gap-2 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-blue-300 text-slate-600 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            title="Buscar cualquier acción (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="hidden lg:inline">¿Qué quieres hacer?</span>
            <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white border border-slate-200 text-slate-400">
              Ctrl+K
            </kbd>
          </button>
        )}

        {/* Quick Link to Share Active Registration Link */}
        {activeRegistrationLink && (
          <button
            onClick={handleCopyRegistrationLink}
            title={`Copiar enlace: ${activeRegistrationLink.textoVisible}`}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5 text-purple-600" />}
            <span className="truncate max-w-[150px]">{copiedLink ? '¡Enlace copiado!' : activeRegistrationLink.textoVisible}</span>
          </button>
        )}

        {/* Google / Gmail Connected Badge */}
        {gmailConfig?.conectado ? (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl text-xs font-bold">
            <Mail className="w-3.5 h-3.5 text-indigo-600" />
            <span className="truncate max-w-[140px]">{gmailConfig.emailConectado || 'Gmail Activo'}</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </div>
        ) : onConnectGoogle ? (
          <button
            onClick={onConnectGoogle}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-slate-600" />
            <span>Conectar Gmail</span>
          </button>
        ) : null}

        {/* Campanita de notificaciones (incidencias, pagos pendientes de corroborar, vencimientos) */}
        <NotificacionesBell
          items={notificaciones}
          onSelectSection={onSelectSection}
          onConfirmarCobroBanco={onConfirmarCobroBanco}
          tema="claro"
        />

        {/* Primary Action Button (Admin or Owner only) */}
        {currentUser?.tipoPerfil !== 'PROFESIONAL' && (
          <button
            onClick={() => (onOpenAddCandidateModal ? onOpenAddCandidateModal() : onSelectSection('candidatos'))}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl shadow-xs transition-all hover:shadow cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Candidato</span>
          </button>
        )}

        {/* User / Session Pill */}
        <div className="flex items-center pl-3 border-l border-slate-200">
          <button
            onClick={onOpenAuthModal}
            title="Ver información de mi perfil"
            className="flex items-center gap-2.5 hover:bg-slate-50 p-1.5 rounded-xl transition-all cursor-pointer text-left"
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs border ${
                currentUser?.tipoPerfil === 'ADMINISTRADOR'
                  ? 'bg-purple-100 border-purple-300 text-purple-800'
                  : currentUser?.tipoPerfil === 'PROPIETARIO'
                  ? 'bg-blue-100 border-blue-300 text-blue-800'
                  : 'bg-amber-100 border-amber-300 text-amber-800'
              }`}
            >
              {currentUser ? currentUser.nombre.charAt(0) : userProfile.nombre.charAt(0)}
            </div>
            <div className="text-left text-xs">
              <p className="font-semibold text-slate-800 leading-none">
                {currentUser ? currentUser.nombre : userProfile.nombre}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5 uppercase tracking-wider font-semibold">
                {currentUser ? currentUser.tipoPerfil : 'PROPIETARIO'}
              </p>
            </div>
          </button>

          {onLogout && (
            <button
              onClick={onLogout}
              title="Cerrar sesión"
              className="ml-2 p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
