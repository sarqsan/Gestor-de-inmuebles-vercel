/**
 * Fuente única de privacidad y protección de datos (RGPD / LOPDGDD).
 *
 * Módulo puro (sin React ni Firestore) utilizable tanto en la interfaz como en
 * el servidor (`server.ts`) para garantizar:
 *  - Una misma versión de política de privacidad para candidatos, inquilinos,
 *    propietarios y profesionales.
 *  - Enmascarado/minimización automática de datos personales antes de enviar
 *    textos libres a proveedores externos de IA.
 */

export const VERSION_POLITICA_PRIVACIDAD = '2026-12-v1';

export type PerfilPrivacidad =
  | 'GENERAL'
  | 'CANDIDATO'
  | 'INQUILINO'
  | 'PROPIETARIO'
  | 'PROFESIONAL';

export interface DatosResponsableRGPD {
  nombreRazonSocial?: string;
  nifCif?: string;
  domicilio?: string;
  emailPrivacidad?: string;
}

export interface SeccionPoliticaPrivacidad {
  titulo: string;
  texto: string;
}

const TEXTO_RESPONSABLE_POR_DEFECTO =
  'El responsable del tratamiento de los datos vinculados a una vivienda es su propietario/arrendador (o el titular administrador que figure en la configuración de la plataforma). Los datos identificativos y de contacto del responsable general pueden completarse en Administración → Configuración.';

export function normalizarDatosResponsableRGPD(
  datos?: DatosResponsableRGPD | null
): DatosResponsableRGPD {
  const limpiar = (v?: string) => (typeof v === 'string' ? v.trim() : '');
  const nombreRazonSocial = limpiar(datos?.nombreRazonSocial);
  const nifCif = limpiar(datos?.nifCif);
  const domicilio = limpiar(datos?.domicilio);
  const emailPrivacidad = limpiar(datos?.emailPrivacidad);
  const limpio: DatosResponsableRGPD = {};
  if (nombreRazonSocial) limpio.nombreRazonSocial = nombreRazonSocial;
  if (nifCif) limpio.nifCif = nifCif;
  if (domicilio) limpio.domicilio = domicilio;
  if (emailPrivacidad) limpio.emailPrivacidad = emailPrivacidad;
  return limpio;
}

export function textoResponsablePolitica(datos?: DatosResponsableRGPD | null): string {
  const limpio = normalizarDatosResponsableRGPD(datos);
  const partes: string[] = [];
  if (limpio.nombreRazonSocial) partes.push(limpio.nombreRazonSocial);
  if (limpio.nifCif) partes.push(`NIF/CIF ${limpio.nifCif}`);
  if (limpio.domicilio) partes.push(`con domicilio en ${limpio.domicilio}`);
  if (limpio.emailPrivacidad) partes.push(`correo de privacidad: ${limpio.emailPrivacidad}`);
  if (!limpio.nombreRazonSocial && !limpio.emailPrivacidad) {
    return TEXTO_RESPONSABLE_POR_DEFECTO;
  }
  return `Responsable del tratamiento: ${partes.join(', ')}. Para los datos específicos de cada vivienda en alquiler, el propietario/arrendador también actúa como responsable en la gestión de su contrato y relación con el inquilino.`;
}

export const RESUMEN_FINALIDAD_POR_PERFIL: Record<PerfilPrivacidad, string> = {
  GENERAL:
    'Gestión integral del alquiler de viviendas, comunicación entre las partes, mantenimiento, seguros y soporte documental/fiscal local.',
  CANDIDATO:
    'Evaluar tu solicitud de alquiler, coordinar visitas y, si procede, consultar viabilidad con la aseguradora de impago para la vivienda seleccionada.',
  INQUILINO:
    'Gestionar tu contrato de alquiler vigente, recibos, lecturas de suministros, incidencias, avisos de pago/renovación y mensajes directos con el propietario.',
  PROPIETARIO:
    'Permitirte administrar tus viviendas, candidatos, contratos, pólizas de seguro, incidencias, gastos, ingresos y guía orientativa de IRPF.',
  PROFESIONAL:
    'Coordinar las reparaciones, avisos de mantenimiento y asignaciones de vivienda en las que participas como técnico o colaborador.',
};

export const SECCIONES_POLITICA_PRIVACIDAD: readonly SeccionPoliticaPrivacidad[] = [
  {
    titulo: '1. Responsable del tratamiento',
    texto: TEXTO_RESPONSABLE_POR_DEFECTO,
  },
  {
    titulo: '2. Base legal y finalidad',
    texto:
      'Tratamos los datos únicamente para gestionar la relación precontractual o contractual de alquiler, atender incidencias y comunicaciones, cumplir obligaciones legales y ofrecer ayuda orientativa de gestión. No vendemos datos ni los usamos para publicidad de terceros.',
  },
  {
    titulo: '3. Datos que se guardan y plazos de conservación',
    texto:
      'Solo se conservan los datos necesarios para cada función. Los datos de candidatos no seleccionados deben eliminarse una vez cerrado el proceso (recomendado: máximo 3 a 6 meses). Los datos de contratos, facturas y fiscalidad se conservan durante los plazos legalmente exigibles en España (habitualmente 4 a 6 años).',
  },
  {
    titulo: '4. Destinatarios y uso de IA',
    texto:
      'Los datos se alojan en infraestructura cloud de Google (Firebase Auth / Firestore) bajo su marco de protección de datos. Cuando se solicita una ayuda de IA (incidencias, lectura de respuestas de aseguradora o comparativa orientativa de pólizas), la aplicación minimiza y oculta previamente identificadores directos (DNI/NIE, IBAN, teléfonos y correos) siempre que no son imprescindibles.',
  },
  {
    titulo: '5. Seguridad en el navegador',
    texto:
      'Las listas con datos personales (propietarios, candidatos, contratos, solicitudes y pólizas) no se almacenan de forma persistente en el navegador del dispositivo: se consultan en sesión segura y se limpian al cerrar sesión.',
  },
  {
    titulo: '6. Tus derechos (RGPD)',
    texto:
      'Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad contactando con el propietario o administrador de la plataforma. También puedes presentar una reclamación ante la Agencia Española de Protección de Datos (www.aepd.es).',
  },
];

/**
 * Enmascara identificadores personales habituales en textos libres de España
 * (DNI/NIE, IBAN, correos electrónicos y teléfonos) antes de enviarlos a IA.
 */
export function enmascararDatosPersonalesTexto(texto: string): string {
  if (!texto || typeof texto !== 'string') return '';
  return texto
    // IBAN español o europeo con o sin espacios/guiones
    .replace(/\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]{4}){3,6}(?:[\s-]?[A-Z0-9]{1,4})?\b/gi, '[IBAN_OCULTO]')
    // DNI / NIE español
    .replace(/\b(?:[XYZxyz][\s-]?\d{7}|\d{8})[\s-]?[A-Za-z]\b/g, '[DNI_OCULTO]')
    // Correos electrónicos
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL_OCULTO]')
    // Teléfonos españoles (móvil o fijo, con o sin +34)
    .replace(/(?:\+34[\s.-]?)?\b[6789]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}\b/g, '[TELEFONO_OCULTO]');
}

/**
 * Indica si un usuario ya aceptó la versión actual de la política de privacidad.
 */
export function tienePrivacidadAceptada(
  usuario: { privacidadAceptada?: boolean; privacidadVersion?: string } | null | undefined
): boolean {
  if (!usuario) return false;
  return usuario.privacidadAceptada === true && usuario.privacidadVersion === VERSION_POLITICA_PRIVACIDAD;
}
