import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { guardarAccesoAuditado } from './auditoriaAccesoFirebase';
import { esEmailMaster } from './masterAdmin';
import { VERSION_POLITICA_PRIVACIDAD } from '../privacidad/politicaPrivacidad';
import type { SolicitudBorradoRGPD, UsuarioApp } from '../types';

export interface RegistroAceptacionPrivacidad {
  privacidadAceptada: true;
  privacidadVersion: string;
  privacidadAceptadaEn: string;
}

/**
 * Persiste cambios de privacidad en `usuarios/{userId}` respetando las reglas
 * de Firestore:
 *  - Para el administrador principal (`isMasterAdmin()`), toda escritura en
 *    `usuarios/{id}` exige un evento nuevo de `audit_logs` en la misma
 *    transacción (`roadmap01AuditId`), por lo que delega en
 *    `guardarAccesoAuditado`.
 *  - Para el resto de perfiles (propietario, profesional, inquilino), usa
 *    `updateDoc` sin alterar `roadmap01AuditId`.
 */
async function escribirPrivacidadUsuario(
  userId: string,
  datos: Record<string, unknown>,
  accionAudit: string
): Promise<void> {
  if (esEmailMaster(auth.currentUser?.email)) {
    await guardarAccesoAuditado('usuarios', userId, datos, accionAudit);
    return;
  }
  await updateDoc(doc(db, 'usuarios', userId), datos);
}

/**
 * Construye los campos canónicos de aceptación RGPD para un usuario.
 */
export function crearRegistroAceptacionPrivacidad(): RegistroAceptacionPrivacidad {
  return {
    privacidadAceptada: true,
    privacidadVersion: VERSION_POLITICA_PRIVACIDAD,
    privacidadAceptadaEn: new Date().toISOString(),
  };
}

/**
 * Persiste la aceptación de la política de privacidad actual en `usuarios/{userId}`.
 * Devuelve los campos guardados para actualizar el estado en memoria.
 */
export async function guardarAceptacionPrivacidadUsuario(
  userId: string
): Promise<RegistroAceptacionPrivacidad> {
  const registro = crearRegistroAceptacionPrivacidad();
  await escribirPrivacidadUsuario(
    userId,
    {
      ...registro,
      updatedAt: registro.privacidadAceptadaEn,
    },
    'ACEPTAR_PRIVACIDAD_RGPD'
  );
  return registro;
}

/**
 * Aplica la aceptación de privacidad sobre un objeto `UsuarioApp` en memoria.
 */
export function aplicarAceptacionPrivacidadUsuario(
  usuario: UsuarioApp,
  registro: RegistroAceptacionPrivacidad
): UsuarioApp {
  return {
    ...usuario,
    ...registro,
    updatedAt: registro.privacidadAceptadaEn,
  };
}

/**
 * Registra una solicitud de supresión/baja RGPD en la propia ficha del usuario.
 * No borra el documento directamente para preservar el historial y las
 * obligaciones legales de contratos y facturación hasta su revisión.
 */
export async function solicitarBorradoRGPDUsuario(
  userId: string,
  motivo?: string
): Promise<SolicitudBorradoRGPD> {
  const ahora = new Date().toISOString();
  const motivoLimpio = motivo?.trim().slice(0, 400);
  const solicitud: SolicitudBorradoRGPD = {
    estado: 'PENDIENTE',
    solicitadaEn: ahora,
    ...(motivoLimpio ? { motivo: motivoLimpio } : {}),
  };
  await escribirPrivacidadUsuario(
    userId,
    {
      solicitudBorradoRGPD: solicitud,
      updatedAt: ahora,
    },
    'SOLICITAR_BORRADO_RGPD'
  );
  return solicitud;
}

/**
 * Cancela una solicitud de borrado RGPD pendiente del propio usuario.
 */
export async function cancelarSolicitudBorradoRGPDUsuario(
  userId: string
): Promise<SolicitudBorradoRGPD> {
  const ahora = new Date().toISOString();
  const solicitud: SolicitudBorradoRGPD = {
    estado: 'CANCELADA',
    solicitadaEn: ahora,
  };
  await escribirPrivacidadUsuario(
    userId,
    {
      solicitudBorradoRGPD: solicitud,
      updatedAt: ahora,
    },
    'CANCELAR_BORRADO_RGPD'
  );
  return solicitud;
}
