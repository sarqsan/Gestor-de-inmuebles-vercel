import type { ComponentType } from 'react';
import {
  Activity,
  ArrowDownUp,
  Banknote,
  Building2,
  Calculator,
  FileSignature,
  FileText,
  HelpCircle,
  History,
  Home,
  Key,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  PieChart,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserMinus,
  Users,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import type { SectionType } from '../types';

export type IconoHub = ComponentType<{ className?: string }>;

export type HubPropietarioId =
  | 'dashboard'
  | 'hub_viviendas'
  | 'hub_economico'
  | 'hub_alquiler'
  | 'hub_operaciones';

export interface ModuloHubDef {
  readonly id: SectionType;
  readonly titulo: string;
  readonly descripcion: string;
  readonly icono: IconoHub;
  readonly colorIcono: string;
  readonly secundario?: boolean;
  readonly badgeKey?:
    | 'inmuebles'
    | 'contratos'
    | 'candidatos'
    | 'preseleccionados'
    | 'solicitudesSeguro'
    | 'cobrosPendientes'
    | 'incidenciasAbiertas'
    | 'polizasProximas';
}

export interface HubPropietarioDef {
  readonly id: HubPropietarioId;
  readonly titulo: string;
  readonly tituloCorto: string;
  readonly descripcion: string;
  readonly icono: IconoHub;
  readonly acentoClase: string;
  readonly modulos: readonly ModuloHubDef[];
}

export const HUBS_PROPIETARIO: readonly HubPropietarioDef[] = [
  {
    id: 'dashboard',
    titulo: 'Panel Principal',
    tituloCorto: 'Inicio',
    descripcion: 'Resumen general de patrimonio, ingresos y tus accesos favoritos',
    icono: LayoutDashboard,
    acentoClase: 'bg-blue-50 text-blue-700 border-blue-200',
    modulos: [],
  },
  {
    id: 'hub_viviendas',
    titulo: 'Mis Viviendas',
    tituloCorto: 'Viviendas',
    descripcion: 'Todo lo relacionado con tus inmuebles, titulares, suministros y rentabilidad',
    icono: Building2,
    acentoClase: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    modulos: [
      {
        id: 'inmuebles',
        titulo: 'Catálogo de Viviendas',
        descripcion: 'Fichas, catastro, habitaciones, contratos anteriores y cobros por piso',
        icono: Home,
        colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        badgeKey: 'inmuebles',
      },
      {
        id: 'titulares',
        titulo: 'Titulares e IBAN',
        descripcion: 'Datos personales, NIF y cuentas bancarias de cada propietario',
        icono: Users,
        colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
      },
      {
        id: 'suministros',
        titulo: 'Suministros',
        descripcion: 'Luz, agua y gas: códigos CUPS, lecturas y consumos',
        icono: Zap,
        colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
      },
      {
        id: 'inversion',
        titulo: 'Inversión y Valoración',
        descripcion: 'Calculadora de compra, reforma, alquiler esperado y rentabilidad',
        icono: TrendingUp,
        colorIcono: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      },
      {
        id: 'propietarios',
        titulo: 'Resumen Propietario',
        descripcion: 'Vista rápida combinada de viviendas, contratos y gastos',
        icono: Wallet,
        colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
        secundario: true,
      },
      {
        id: 'datos',
        titulo: 'Importar / Exportar',
        descripcion: 'Carga o descarga copias de tus datos en JSON, CSV o Excel',
        icono: ArrowDownUp,
        colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
        secundario: true,
      },
    ],
  },
  {
    id: 'hub_economico',
    titulo: 'Dinero e Impuestos',
    tituloCorto: 'Dinero',
    descripcion: 'Ingresos, gastos, declaración IRPF, hipotecas y archivo económico',
    icono: Wallet,
    acentoClase: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    modulos: [
      {
        id: 'cobros',
        titulo: 'Ingresos y Gastos',
        descripcion: 'Registra cobros, IBI, seguros, comunidad, subidas de renta y contratos anteriores',
        icono: Receipt,
        colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        badgeKey: 'cobrosPendientes',
      },
      {
        id: 'fiscal',
        titulo: 'Fiscalidad IRPF',
        descripcion: 'Guía paso a paso para el Modelo 100 con datos de inquilinos y casillas',
        icono: Calculator,
        colorIcono: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      },
      {
        id: 'financiacion',
        titulo: 'Financiación e Hipotecas',
        descripcion: 'Préstamos, intereses deducibles y cuadros de amortización',
        icono: Landmark,
        colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
      },
      {
        id: 'facturacion',
        titulo: 'Facturación y Archivo',
        descripcion: 'Facturas y justificantes guardados ordenados por ejercicio',
        icono: FileText,
        colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
      },
      {
        id: 'informes',
        titulo: 'Informes y Exportación',
        descripcion: 'Resúmenes de patrimonio, rentabilidad y exportes para tu asesor',
        icono: PieChart,
        colorIcono: 'bg-violet-50 text-violet-700 border-violet-200',
      },
      {
        id: 'conciliacion',
        titulo: 'Conciliación Bancaria',
        descripcion: 'Importa extractos bancarios y cruza movimientos con tus cobros',
        icono: Banknote,
        colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
        secundario: true,
      },
      {
        id: 'tesoreria',
        titulo: 'Mis Liquidaciones',
        descripcion: 'Estado de cuenta mensual y neto transferido',
        icono: Wallet,
        colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
        secundario: true,
      },
    ],
  },
  {
    id: 'hub_alquiler',
    titulo: 'Alquiler e Inquilinos',
    tituloCorto: 'Alquiler',
    descripcion: 'Contratos en vigor e históricos, candidatos, visitas y seguros de impago',
    icono: FileSignature,
    acentoClase: 'bg-purple-50 text-purple-700 border-purple-200',
    modulos: [
      {
        id: 'formalizacion',
        titulo: 'Mis Contratos',
        descripcion: 'Contratos activos, históricos AEAT, subidas de renta y renovaciones',
        icono: FileText,
        colorIcono: 'bg-purple-50 text-purple-700 border-purple-200',
        badgeKey: 'contratos',
      },
      {
        id: 'candidatos',
        titulo: 'Candidatos',
        descripcion: 'Solicitantes interesados, solvencia y estado del proceso',
        icono: Users,
        colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
        badgeKey: 'candidatos',
      },
      {
        id: 'preseleccionados',
        titulo: 'Visitas y Preselección',
        descripcion: 'Agenda de visitas, citas confirmadas y documentación recibida',
        icono: Key,
        colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        badgeKey: 'preseleccionados',
      },
      {
        id: 'seguro_impago',
        titulo: 'Seguro de Impago',
        descripcion: 'Estudios de viabilidad y solvencia con aseguradoras',
        icono: ShieldCheck,
        colorIcono: 'bg-teal-50 text-teal-700 border-teal-200',
        badgeKey: 'solicitudesSeguro',
      },
      {
        id: 'recomercializacion',
        titulo: 'Recomercializar',
        descripcion: 'Gestión de salida, inspección y nueva puesta en alquiler',
        icono: RefreshCw,
        colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
        secundario: true,
      },
      {
        id: 'analisis',
        titulo: 'Análisis de Solvencia',
        descripcion: 'Informes detallados de documentación y capacidad de pago',
        icono: Sparkles,
        colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
        secundario: true,
      },
    ],
  },
  {
    id: 'hub_operaciones',
    titulo: 'Mantenimiento y Seguros',
    tituloCorto: 'Día a día',
    descripcion: 'Incidencias, reparaciones, pólizas de seguro y actas de entrada/salida',
    icono: Wrench,
    acentoClase: 'bg-amber-50 text-amber-700 border-amber-200',
    modulos: [
      {
        id: 'incidencias',
        titulo: 'Incidencias y Averías',
        descripcion: 'Seguimiento de partes, reparaciones y comunicación de averías',
        icono: LifeBuoy,
        colorIcono: 'bg-rose-50 text-rose-700 border-rose-200',
        badgeKey: 'incidenciasAbiertas',
      },
      {
        id: 'operaciones',
        titulo: 'Mantenimiento',
        descripcion: 'Tareas planificadas, reformas y coordinación de profesionales',
        icono: Activity,
        colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
      },
      {
        id: 'polizas',
        titulo: 'Pólizas y Seguros',
        descripcion: 'Seguros de hogar e impago, renovaciones y coberturas',
        icono: ShieldCheck,
        colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
        badgeKey: 'polizasProximas',
      },
      {
        id: 'actas',
        titulo: 'Actas de Entrada / Salida',
        descripcion: 'Inventario, fotografías, firma digital y resumen en PDF',
        icono: FileText,
        colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      },
    ],
  },
];

export const SYSTEM_ITEMS_PROPIETARIO: readonly {
  id: SectionType;
  titulo: string;
  descripcion: string;
  icono: IconoHub;
}[] = [
  {
    id: 'configuracion',
    titulo: 'Mi Cuenta',
    descripcion: 'Preferencias, seguridad e importación/exportación',
    icono: Settings,
  },
  {
    id: 'ayuda',
    titulo: 'Ayuda',
    descripcion: 'Guías rápidas y explicaciones por pantalla',
    icono: HelpCircle,
  },
];

const SECCION_A_HUB_MAP: Partial<Record<SectionType, HubPropietarioId>> = {};
for (const hub of HUBS_PROPIETARIO) {
  for (const mod of hub.modulos) {
    SECCION_A_HUB_MAP[mod.id] = hub.id;
  }
}
// Alias / rutas secundarias
SECCION_A_HUB_MAP.gastos = 'hub_economico';
SECCION_A_HUB_MAP.candidatos = 'hub_alquiler';
SECCION_A_HUB_MAP.solicitudes = 'hub_alquiler';
SECCION_A_HUB_MAP.nuevo_candidato = 'hub_alquiler';
SECCION_A_HUB_MAP.cuestionario = 'hub_alquiler';

export function esHubPropietario(section: SectionType): section is Exclude<HubPropietarioId, 'dashboard'> {
  return (
    section === 'hub_viviendas' ||
    section === 'hub_economico' ||
    section === 'hub_alquiler' ||
    section === 'hub_operaciones'
  );
}

export function obtenerHubPropietario(id: HubPropietarioId): HubPropietarioDef | undefined {
  return HUBS_PROPIETARIO.find((h) => h.id === id);
}

/** Devuelve el hub padre al que pertenece una subpantalla (null si es dashboard, un hub o sistema). */
export function hubPadreDeSeccion(section: SectionType): HubPropietarioDef | null {
  if (section === 'dashboard' || esHubPropietario(section)) return null;
  const hubId = SECCION_A_HUB_MAP[section];
  if (!hubId || hubId === 'dashboard') return null;
  return HUBS_PROPIETARIO.find((h) => h.id === hubId) ?? null;
}

/** Devuelve el ítem de menú principal activo para resaltar en Sidebar / MobileNav. */
export function itemMenuActivoPropietario(section: SectionType): SectionType {
  if (section === 'configuracion' || section === 'ayuda' || section === 'dashboard' || esHubPropietario(section)) {
    return section;
  }
  return SECCION_A_HUB_MAP[section] ?? 'dashboard';
}

// ── Buscador «¿Qué quieres hacer?» y Favoritos configurables por usuario ─────

export type AccionDirectaBuscadorId =
  | 'nuevo_gasto_ingreso'
  | 'nuevo_contrato_anterior'
  | 'nuevo_candidato';

export interface AccionBuscadorDef {
  readonly id: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly rutaLabel: string;
  readonly icono: IconoHub;
  readonly colorIcono: string;
  readonly section?: SectionType;
  readonly accionDirecta?: AccionDirectaBuscadorId;
  readonly keywords: readonly string[];
}

export const ACCIONES_BUSCADOR_PROPIETARIO: readonly AccionBuscadorDef[] = [
  {
    id: 'act_gasto_ingreso',
    titulo: 'Añadir gasto o ingreso',
    descripcion: 'Registra un cobro de alquiler, IBI, seguro, comunidad o reparación',
    rutaLabel: 'Dinero e Impuestos → Ingresos y Gastos',
    icono: Plus,
    colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accionDirecta: 'nuevo_gasto_ingreso',
    keywords: [
      'gasto', 'ingreso', 'añadir', 'anadir', 'registrar', 'cobro', 'pago',
      'ibi', 'basura', 'comunidad', 'seguro', 'recibo', 'factura', 'reparacion',
      'alquiler', 'mensualidad', 'apunte', 'movimiento', 'dinero',
    ],
  },
  {
    id: 'act_contrato_anterior',
    titulo: 'Añadir contrato anterior',
    descripcion: 'Registra un inquilino pasado con fechas e importes para Hacienda',
    rutaLabel: 'Alquiler e Inquilinos → Mis Contratos',
    icono: History,
    colorIcono: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    accionDirecta: 'nuevo_contrato_anterior',
    keywords: [
      'contrato antiguo', 'contrato anterior', 'historico', 'pasado', 'viejo',
      'ex inquilino', 'inquilino anterior', 'baja', 'hacienda', 'aeat', 'cerrado',
      'añadir contrato', 'falta contrato',
    ],
  },
  {
    id: 'act_fiscal_irpf',
    titulo: 'Preparar declaración IRPF',
    descripcion: 'Guía paso a paso Modelo 100 con casillas e importes por vivienda',
    rutaLabel: 'Dinero e Impuestos → Fiscalidad IRPF',
    icono: Calculator,
    colorIcono: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    section: 'fiscal',
    keywords: [
      'irpf', 'hacienda', 'declaracion', 'renta', 'modelo 100', 'casilla',
      'impuesto', 'impuestos', 'fiscal', 'fiscalidad', 'aeat', 'deduccion',
      'amortizacion', 'reduccion', 'asesor', 'anualidad',
    ],
  },
  {
    id: 'act_subir_renta',
    titulo: 'Subir o actualizar renta',
    descripcion: 'Cambia la cuota mensual desde una fecha futura sin alterar pagos previos',
    rutaLabel: 'Dinero e Impuestos → Ingresos y Gastos',
    icono: TrendingUp,
    colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    section: 'cobros',
    keywords: [
      'subir renta', 'actualizar renta', 'ipc', 'subida', 'cambiar cuota',
      'cuota', 'revisar renta', 'reajuste', 'aumento', 'bajar renta', 'alquiler',
    ],
  },
  {
    id: 'act_baja_inquilino',
    titulo: 'Dar de baja / cambiar inquilino',
    descripcion: 'Cierra un contrato actual conservando sus pagos y crea el nuevo',
    rutaLabel: 'Alquiler e Inquilinos → Mis Contratos',
    icono: UserMinus,
    colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
    section: 'formalizacion',
    keywords: [
      'baja', 'cambio inquilino', 'marcha', 'se va', 'salir', 'rescindir',
      'finalizar contrato', 'reemplazo', 'sustituir', 'nuevo inquilino',
    ],
  },
  {
    id: 'act_ver_viviendas',
    titulo: 'Ver mis viviendas',
    descripcion: 'Abre tus pisos, habitaciones, catastro, valoraciones y contratos por vivienda',
    rutaLabel: 'Mis Viviendas → Catálogo',
    icono: Home,
    colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    section: 'inmuebles',
    keywords: [
      'vivienda', 'viviendas', 'piso', 'pisos', 'inmueble', 'inmuebles', 'casa',
      'habitacion', 'habitaciones', 'catastro', 'referencia catastral',
      'codigo postal', 'ficha', 'alta vivienda', 'nueva vivienda',
    ],
  },
  {
    id: 'act_ingresos_gastos',
    titulo: 'Ver todos los ingresos y gastos',
    descripcion: 'Consulta, edita, elimina movimientos o comprueba un justificante de pago',
    rutaLabel: 'Dinero e Impuestos → Ingresos y Gastos',
    icono: Receipt,
    colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
    section: 'cobros',
    keywords: [
      'ingresos y gastos', 'movimientos', 'justificante', 'comprobar pago',
      'eliminar gasto', 'editar gasto', 'borrar', 'historial pagos', 'cobros',
      'pagos', 'balance', 'impago', 'pendiente',
    ],
  },
  {
    id: 'act_titulares',
    titulo: 'Titulares e IBAN',
    descripcion: 'Edita propietarios, NIF/DNI, porcentajes y cuentas bancarias',
    rutaLabel: 'Mis Viviendas → Titulares e IBAN',
    icono: Users,
    colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
    section: 'titulares',
    keywords: [
      'titular', 'titulares', 'propietario', 'iban', 'cuenta bancaria', 'banco',
      'nif', 'dni', 'porcentaje', 'copropietario', 'arrendador',
    ],
  },
  {
    id: 'act_contratos',
    titulo: 'Ver mis contratos',
    descripcion: 'Consulta contratos en vigor, fechas, fianzas e históricos',
    rutaLabel: 'Alquiler e Inquilinos → Mis Contratos',
    icono: FileText,
    colorIcono: 'bg-purple-50 text-purple-700 border-purple-200',
    section: 'formalizacion',
    keywords: [
      'contrato', 'contratos', 'fianza', 'fechas', 'editar fechas', 'vigencia',
      'lau', 'renovacion', 'documento contrato', 'firmar', 'formalizacion',
    ],
  },
  {
    id: 'act_incidencias',
    titulo: 'Registrar incidencia o avería',
    descripcion: 'Abre un parte de avería y haz seguimiento de la reparación',
    rutaLabel: 'Mantenimiento y Seguros → Incidencias',
    icono: LifeBuoy,
    colorIcono: 'bg-rose-50 text-rose-700 border-rose-200',
    section: 'incidencias',
    keywords: [
      'incidencia', 'averia', 'roto', 'arreglar', 'grifo', 'caldera', 'gotera',
      'fontanero', 'electricista', 'parte', 'reparar', 'problema', 'daño',
    ],
  },
  {
    id: 'act_mantenimiento',
    titulo: 'Mantenimiento y reformas',
    descripcion: 'Organiza tareas preventivas, obras y presupuestos de reforma',
    rutaLabel: 'Mantenimiento y Seguros → Mantenimiento',
    icono: Activity,
    colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
    section: 'operaciones',
    keywords: ['mantenimiento', 'reforma', 'obra', 'tarea', 'profesional', 'presupuesto', 'pintar'],
  },
  {
    id: 'act_polizas',
    titulo: 'Pólizas y seguros',
    descripcion: 'Revisa seguros de hogar e impago y fechas de renovación',
    rutaLabel: 'Mantenimiento y Seguros → Pólizas y Seguros',
    icono: ShieldCheck,
    colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
    section: 'polizas',
    keywords: ['poliza', 'seguro', 'seguros', 'hogar', 'renovacion', 'prima', 'cobertura', 'aseguradora'],
  },
  {
    id: 'act_financiacion',
    titulo: 'Hipotecas y financiación',
    descripcion: 'Consulta préstamos, capital pendiente e intereses anuales',
    rutaLabel: 'Dinero e Impuestos → Financiación',
    icono: Landmark,
    colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
    section: 'financiacion',
    keywords: ['hipoteca', 'prestamo', 'financiacion', 'interes', 'intereses', 'cuota banco', 'amortizacion', 'deuda'],
  },
  {
    id: 'act_suministros',
    titulo: 'Suministros (luz, agua, gas)',
    descripcion: 'Consulta códigos CUPS, lecturas y consumos por inmueble',
    rutaLabel: 'Mis Viviendas → Suministros',
    icono: Zap,
    colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
    section: 'suministros',
    keywords: ['suministro', 'suministros', 'luz', 'agua', 'gas', 'cups', 'contador', 'lectura', 'consumo', 'internet'],
  },
  {
    id: 'act_candidatos',
    titulo: 'Ver candidatos y visitas',
    descripcion: 'Gestiona solicitantes interesados, documentación y agenda de visitas',
    rutaLabel: 'Alquiler e Inquilinos → Candidatos',
    icono: Users,
    colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
    section: 'candidatos',
    keywords: ['candidato', 'candidatos', 'solicitante', 'visita', 'buscar inquilino', 'preseleccion', 'nomina'],
  },
  {
    id: 'act_nuevo_candidato',
    titulo: 'Añadir nuevo candidato',
    descripcion: 'Registra a una persona interesada en alquilar una vivienda',
    rutaLabel: 'Alquiler e Inquilinos → Candidatos',
    icono: Plus,
    colorIcono: 'bg-blue-50 text-blue-700 border-blue-200',
    accionDirecta: 'nuevo_candidato',
    keywords: ['nuevo candidato', 'añadir candidato', 'interesado', 'alta solicitante'],
  },
  {
    id: 'act_seguro_impago',
    titulo: 'Seguro de impago',
    descripcion: 'Estudia la solvencia de un candidato con las aseguradoras',
    rutaLabel: 'Alquiler e Inquilinos → Seguro de Impago',
    icono: ShieldCheck,
    colorIcono: 'bg-teal-50 text-teal-700 border-teal-200',
    section: 'seguro_impago',
    keywords: ['impago', 'estudio solvencia', 'asegurabilidad', 'seag', 'arag', 'caser', 'mutua'],
  },
  {
    id: 'act_actas',
    titulo: 'Actas de entrada y salida',
    descripcion: 'Inventario, fotos, firma digital y generación de PDF',
    rutaLabel: 'Mantenimiento y Seguros → Actas',
    icono: FileText,
    colorIcono: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    section: 'actas',
    keywords: ['acta', 'actas', 'inventario', 'llaves', 'fotos', 'entrada', 'salida', 'pdf'],
  },
  {
    id: 'act_informes',
    titulo: 'Informes y exportación',
    descripcion: 'Descarga resúmenes de patrimonio, rentabilidad y datos para tu gestor',
    rutaLabel: 'Dinero e Impuestos → Informes',
    icono: PieChart,
    colorIcono: 'bg-violet-50 text-violet-700 border-violet-200',
    section: 'informes',
    keywords: ['informe', 'informes', 'exportar', 'pdf', 'excel', 'resumen', 'rentabilidad', 'gestoria', 'asesor'],
  },
  {
    id: 'act_facturacion',
    titulo: 'Facturación y archivo',
    descripcion: 'Consulta facturas y archivo documental por ejercicio',
    rutaLabel: 'Dinero e Impuestos → Facturación',
    icono: FileText,
    colorIcono: 'bg-amber-50 text-amber-700 border-amber-200',
    section: 'facturacion',
    keywords: ['facturacion', 'archivo', 'documentos', 'facturas', 'justificantes', 'guardar'],
  },
  {
    id: 'act_conciliacion',
    titulo: 'Conciliación bancaria',
    descripcion: 'Cruza un extracto bancario CSV con tus cobros y gastos',
    rutaLabel: 'Dinero e Impuestos → Conciliación',
    icono: Banknote,
    colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
    section: 'conciliacion',
    keywords: ['conciliacion', 'extracto', 'csv', 'banco', 'puntear', 'cruzar'],
  },
  {
    id: 'act_inversion',
    titulo: 'Calculadora de inversión',
    descripcion: 'Simula costes de compra, reforma y rentabilidad esperada',
    rutaLabel: 'Mis Viviendas → Inversión',
    icono: TrendingUp,
    colorIcono: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    section: 'inversion',
    keywords: ['inversion', 'calculadora', 'comprar', 'rentabilidad', 'simulador', 'valoracion'],
  },
  {
    id: 'act_importar_exportar',
    titulo: 'Importar / Exportar datos',
    descripcion: 'Carga o descarga copias de seguridad JSON, CSV o Excel',
    rutaLabel: 'Mis Viviendas → Importar / Exportar',
    icono: ArrowDownUp,
    colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
    section: 'datos',
    keywords: ['importar', 'exportar', 'copia', 'backup', 'json', 'rentasync', 'migracion', 'cargar datos'],
  },
  {
    id: 'act_configuracion',
    titulo: 'Mi cuenta y ajustes',
    descripcion: 'Perfil, seguridad, preferencias visuales y conexiones',
    rutaLabel: 'Sistema → Mi Cuenta',
    icono: Settings,
    colorIcono: 'bg-slate-100 text-slate-700 border-slate-200',
    section: 'configuracion',
    keywords: ['cuenta', 'perfil', 'ajustes', 'configuracion', 'tema', 'oscuro', 'correo', 'password', 'contraseña'],
  },
];

export const MAX_FAVORITOS_PROPIETARIO = 6;

const STORAGE_FAVS_PREFIX = 'rentselect_favs_v1_';
const STORAGE_RECIENTES_PREFIX = 'rentselect_recientes_v1_';

function normalizarTexto(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buscarAccionesPropietario(
  consulta: string,
  acciones: readonly AccionBuscadorDef[] = ACCIONES_BUSCADOR_PROPIETARIO
): AccionBuscadorDef[] {
  const q = normalizarTexto(consulta);
  if (!q) return [...acciones];
  const tokens = q.split(' ').filter(Boolean);

  const puntuados: Array<{ accion: AccionBuscadorDef; score: number }> = [];
  for (const accion of acciones) {
    const tituloN = normalizarTexto(accion.titulo);
    const descN = normalizarTexto(accion.descripcion);
    const rutaN = normalizarTexto(accion.rutaLabel);
    const kwN = accion.keywords.map(normalizarTexto);

    let score = 0;
    let todosCoinciden = true;

    for (const tok of tokens) {
      let tokScore = 0;
      if (tituloN === tok) tokScore = 100;
      else if (tituloN.startsWith(tok)) tokScore = 50;
      else if (tituloN.includes(tok)) tokScore = 35;

      for (const kw of kwN) {
        if (kw === tok) tokScore = Math.max(tokScore, 60);
        else if (kw.startsWith(tok)) tokScore = Math.max(tokScore, 30);
        else if (kw.includes(tok)) tokScore = Math.max(tokScore, 20);
      }

      if (descN.includes(tok)) tokScore = Math.max(tokScore, 12);
      if (rutaN.includes(tok)) tokScore = Math.max(tokScore, 8);

      if (tokScore === 0) {
        todosCoinciden = false;
        break;
      }
      score += tokScore;
    }

    if (todosCoinciden && score > 0) {
      if (tituloN.includes(q)) score += 40;
      if (kwN.some((kw) => kw.includes(q))) score += 25;
      puntuados.push({ accion, score });
    }
  }

  return puntuados
    .sort((a, b) => b.score - a.score)
    .map((p) => p.accion);
}

export function cargarFavoritosPropietario(userId?: string | null): string[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_FAVS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validos = new Set(ACCIONES_BUSCADOR_PROPIETARIO.map((a) => a.id));
    return parsed
      .filter((id): id is string => typeof id === 'string' && validos.has(id))
      .slice(0, MAX_FAVORITOS_PROPIETARIO);
  } catch {
    return [];
  }
}

export function guardarFavoritosPropietario(userId: string | undefined | null, ids: readonly string[]): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_FAVS_PREFIX}${userId}`,
      JSON.stringify(ids.slice(0, MAX_FAVORITOS_PROPIETARIO))
    );
  } catch {
    // Silencioso en caso de almacenamiento bloqueado
  }
}

export function cargarRecientesPropietario(userId?: string | null): string[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_RECIENTES_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validos = new Set(ACCIONES_BUSCADOR_PROPIETARIO.map((a) => a.id));
    return parsed
      .filter((id): id is string => typeof id === 'string' && validos.has(id))
      .slice(0, 4);
  } catch {
    return [];
  }
}

export function registrarRecientePropietario(userId: string | undefined | null, accionId: string): string[] {
  const prev = cargarRecientesPropietario(userId).filter((id) => id !== accionId);
  const next = [accionId, ...prev].slice(0, 4);
  if (userId && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${STORAGE_RECIENTES_PREFIX}${userId}`, JSON.stringify(next));
    } catch {
      // Silencioso
    }
  }
  return next;
}
