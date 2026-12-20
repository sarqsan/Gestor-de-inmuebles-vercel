/**
 * Modal unificado de Política de Privacidad (RGPD / LOPDGDD) y casilla
 * reutilizable de consentimiento para candidatos, inquilinos, propietarios
 * y profesionales.
 */
import React, { useEffect, useState } from 'react';
import { getDoc } from 'firebase/firestore';
import { CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import {
  RESUMEN_FINALIDAD_POR_PERFIL,
  SECCIONES_POLITICA_PRIVACIDAD,
  VERSION_POLITICA_PRIVACIDAD,
  textoResponsablePolitica,
  type DatosResponsableRGPD,
  type PerfilPrivacidad,
} from '../../privacidad/politicaPrivacidad';
import { MODULOS_CONFIG_REF } from '../../lib/firebase';
import { useDialogoAccesible } from '../../accesibilidad/dialogo';

interface ModalProps {
  isOpen: boolean;
  onClose?: () => void;
  perfil?: PerfilPrivacidad;
  contextoVivienda?: string;
  /** Datos del responsable si el padre ya los tiene cargados. Si se omite, se leen al abrir. */
  datosResponsable?: DatosResponsableRGPD;
  /** Cuando es true, exige aceptar la política antes de continuar en la app. */
  modoObligatorio?: boolean;
  onAceptar?: () => Promise<void> | void;
  guardando?: boolean;
  error?: string;
}

export const PoliticaPrivacidadModal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  perfil = 'GENERAL',
  contextoVivienda,
  datosResponsable,
  modoObligatorio = false,
  onAceptar,
  guardando = false,
  error,
}) => {
  const [leidoYAceptado, setLeidoYAceptado] = useState(false);
  const [datosCargados, setDatosCargados] = useState<DatosResponsableRGPD | undefined>(undefined);

  useEffect(() => {
    if (!isOpen || datosResponsable !== undefined) return;
    let vigente = true;
    getDoc(MODULOS_CONFIG_REF)
      .then((snap) => {
        if (!vigente) return;
        const data = snap.exists() ? (snap.data() as { datosResponsableRGPD?: DatosResponsableRGPD }) : undefined;
        setDatosCargados(data?.datosResponsableRGPD);
      })
      .catch(() => {
        // Si no se puede leer, se mantiene el texto general por defecto.
      });
    return () => {
      vigente = false;
    };
  }, [isOpen, datosResponsable]);

  const { refDialogo, propsDialogo } = useDialogoAccesible(
    {
      abierto: isOpen,
      onCerrar: modoObligatorio ? () => undefined : onClose ?? (() => undefined),
    },
    'Política de Privacidad y Protección de Datos'
  );

  if (!isOpen) return null;

  const finalidadPerfil = RESUMEN_FINALIDAD_POR_PERFIL[perfil] || RESUMEN_FINALIDAD_POR_PERFIL.GENERAL;
  const datosResponsableEfectivos = datosResponsable !== undefined ? datosResponsable : datosCargados;
  const secciones = SECCIONES_POLITICA_PRIVACIDAD.map((sec, idx) =>
    idx === 0 ? { ...sec, texto: textoResponsablePolitica(datosResponsableEfectivos) } : sec
  );

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        ref={refDialogo}
        {...propsDialogo}
        className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold leading-tight">
                Privacidad y Protección de Datos (RGPD)
              </h2>
              <p className="text-[11px] text-slate-300">
                Versión {VERSION_POLITICA_PRIVACIDAD}
                {contextoVivienda ? ` · ${contextoVivienda}` : ''}
              </p>
            </div>
          </div>
          {!modoObligatorio && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4 overflow-y-auto text-xs text-slate-700 leading-relaxed">
          <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950">
            <p className="font-bold flex items-center gap-1.5 mb-1">
              <Lock className="w-3.5 h-3.5 text-blue-700" />
              Finalidad para tu perfil
            </p>
            <p>{finalidadPerfil}</p>
          </div>

          <div className="space-y-3">
            {secciones.map((sec) => (
              <div key={sec.titulo} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <h3 className="font-bold text-slate-900 mb-1">{sec.titulo}</h3>
                <p className="text-slate-600">{sec.texto}</p>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500">
            Aviso: este documento es una base técnica y operativa informativa. Se recomienda validarlo con asesoría legal según tu forma jurídica antes de un uso comercial abierto.
          </p>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error}
            </div>
          )}

          {modoObligatorio && (
            <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={leidoYAceptado}
                onChange={(e) => setLeidoYAceptado(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs text-slate-800">
                He leído y acepto la <strong>Política de Privacidad y Protección de Datos</strong> (versión {VERSION_POLITICA_PRIVACIDAD}) para utilizar la aplicación.
              </span>
            </label>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
          {modoObligatorio ? (
            <button
              type="button"
              disabled={!leidoYAceptado || guardando}
              onClick={() => onAceptar?.()}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {guardando ? 'Guardando aceptación...' : 'Aceptar y continuar'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
            >
              Entendido
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  perfil: PerfilPrivacidad;
  contextoVivienda?: string;
  id?: string;
  texto?: string;
}

export const CheckboxPrivacidadRGPD: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  perfil,
  contextoVivienda,
  id = 'checkbox-privacidad-rgpd',
  texto = 'He leído y acepto el tratamiento de mis datos personales conforme a la normativa de protección de datos (RGPD).',
}) => {
  const [mostrarModal, setMostrarModal] = useState(false);

  return (
    <>
      <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
        />
        <label htmlFor={id} className="leading-snug cursor-pointer">
          {texto}{' '}
          <button
            type="button"
            onClick={() => setMostrarModal(true)}
            className="text-blue-700 font-bold underline hover:text-blue-800 cursor-pointer"
          >
            Ver política de privacidad
          </button>
        </label>
      </div>
      <PoliticaPrivacidadModal
        isOpen={mostrarModal}
        onClose={() => setMostrarModal(false)}
        perfil={perfil}
        contextoVivienda={contextoVivienda}
      />
    </>
  );
};
