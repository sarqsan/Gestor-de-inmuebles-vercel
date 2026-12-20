import React, { useEffect, useMemo, useState } from 'react';
import {
  CambioRentaContrato,
  CobroPeriodo,
  ContratoFormalizacion,
  Inmueble,
  UsuarioApp,
} from '../../types';
import { sincronizarImportesPrevistos } from '../../utils/sincronizacionRentaCobros';
import {
  esContratoActualmenteVigente,
  previsualizarReajusteFechas,
  reajustarFechasYCuotasContrato,
} from '../../utils/contratoFechasEngine';
import { formatEuro } from '../../utils/formatters';
import { Calendar, CheckCircle2, History, TrendingUp, UserMinus, UserPlus, X } from 'lucide-react';
import { useDialogoAccesible } from '../../accesibilidad/dialogo';

export type ModoGestionContrato = 'HISTORICO' | 'ACTUALIZAR_RENTA' | 'BAJA_REEMPLAZO' | 'EDITAR_FECHAS';

interface Props {
  modo: ModoGestionContrato;
  abierto: boolean;
  onCerrar: () => void;
  inmuebles: Inmueble[];
  inmuebleIdInicial?: string;
  contrato?: ContratoFormalizacion | null;
  currentUser?: UsuarioApp | null;
  onGuardarContrato: (contrato: ContratoFormalizacion) => Promise<void> | void;
  onExito?: (mensaje: string) => void;
}

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function generarCobrosPagadosHistoricos(
  contratoId: string,
  inmueble: Inmueble,
  inquilinoId: string,
  inquilinoNombre: string,
  inquilinoDni: string,
  fechaInicio: string,
  fechaFin: string,
  rentaMensual: number,
  marcarPagados: boolean,
  propietarioId: string,
): CobroPeriodo[] {
  if (!fechaInicio || !fechaFin || fechaInicio > fechaFin) return [];
  const [yIni, mIni] = fechaInicio.slice(0, 7).split('-').map(Number);
  const [yFin, mFin] = fechaFin.slice(0, 7).split('-').map(Number);
  if (!yIni || !mIni || !yFin || !mFin) return [];
  const res: CobroPeriodo[] = [];
  let y = yIni;
  let m = mIni;
  let guard = 0;
  const ahora = new Date().toISOString();
  while ((y < yFin || (y === yFin && m <= mFin)) && guard < 120) {
    guard++;
    const periodo = `${y}-${String(m).padStart(2, '0')}`;
    const fechaVenc = `${periodo}-05`;
    res.push({
      id: `cobro_${contratoId}_${y}_${String(m).padStart(2, '0')}`,
      inmuebleId: inmueble.id,
      contratoId,
      inquilinoId,
      propietarioId,
      inmuebleDireccion: inmueble.direccion,
      inmuebleCiudad: inmueble.ciudad,
      inquilinoNombre,
      inquilinoDni,
      mes: m,
      anio: y,
      periodoMesAnio: periodo,
      nombreMes: `${MESES_ES[m - 1]} ${y}`,
      importePrevisto: rentaMensual,
      importeRecibido: marcarPagados ? rentaMensual : 0,
      fechaVencimiento: fechaVenc,
      fechaPago: marcarPagados ? fechaVenc : undefined,
      estado: marcarPagados ? 'PAGADO' : 'PENDIENTE',
      metodoPago: marcarPagados ? 'transferencia' : undefined,
      observaciones: marcarPagados
        ? 'Registrado con contrato histórico (conservado para Hacienda / AEAT)'
        : undefined,
      fechaRegistro: ahora,
      historialCambios: [
        {
          id: `hist_${Date.now()}_${guard}`,
          fecha: ahora,
          accion: marcarPagados
            ? 'Cobro histórico registrado como pagado'
            : 'Periodo histórico generado pendiente',
          estadoNuevo: marcarPagados ? 'PAGADO' : 'PENDIENTE',
          importeNuevo: marcarPagados ? rentaMensual : rentaMensual,
        },
      ],
    });
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return res;
}

function crearContratoBase(params: {
  id: string;
  inmueble: Inmueble;
  propietarioId: string;
  nombre: string;
  dni: string;
  telefono: string;
  email: string;
  cotitularNombre?: string;
  cotitularDni?: string;
  rentaMensual: number;
  fechaInicio: string;
  fechaFin?: string;
  esVigente: boolean;
  modalidadAlquiler: 'completo' | 'habitaciones';
  motivoBaja?: string;
  contratoOrigenId?: string;
  cobros?: CobroPeriodo[];
  nota: string;
  usuarioNombre?: string;
}): ContratoFormalizacion {
  const ahora = new Date().toISOString();
  const candId = `inq_manual_${params.id}`;
  return {
    id: params.id,
    candidatoId: candId,
    inmuebleId: params.inmueble.id,
    propietarioId: params.propietarioId,
    inmuebleNombre: params.inmueble.direccion,
    inmuebleDireccion: params.inmueble.direccion,
    inmuebleCiudad: params.inmueble.ciudad || '',
    inmuebleCodigoPostal: params.inmueble.codigoPostal,
    inmuebleReferenciaCatastral: params.inmueble.referenciaCatastral,
    propietarioNombre: params.inmueble.datosFiscales?.propietarioPrincipal?.nombre || '',
    propietarioDni: params.inmueble.datosFiscales?.propietarioPrincipal?.nifDni || '',
    propietarioDireccion: '',
    propietarioTelefono: '',
    propietarioEmail: '',
    propietarioIban: '',
    candidatoNombre: params.nombre.trim(),
    candidatoDni: params.dni.trim().toUpperCase(),
    candidatoTelefono: params.telefono.trim(),
    candidatoEmail: params.email.trim(),
    tieneCotitular: Boolean(params.cotitularNombre?.trim()),
    cotitularNombre: params.cotitularNombre?.trim() || undefined,
    cotitularDni: params.cotitularDni?.trim().toUpperCase() || undefined,
    rentaMensual: params.rentaMensual,
    fianzaLegalMeses: 1,
    fianzaLegalImporte: params.rentaMensual,
    garantiaAdicionalMeses: 0,
    garantiaAdicionalImporte: 0,
    fechaInicioContrato: params.fechaInicio,
    fechaFinContrato: params.fechaFin || undefined,
    esVigente: params.esVigente,
    modalidadAlquiler: params.modalidadAlquiler,
    modalidadContractual: params.modalidadAlquiler === 'habitaciones' ? 'HABITACION' : 'VIVIENDA_HABITUAL',
    duracionAnios: 1,
    diaLimitePagoMes: 5,
    permitirMascotas: false,
    permitirSubarriendo: false,
    incluyeMueblesInventario: false,
    gastosComunidadCargo: 'arrendador',
    ibiCargo: 'arrendador',
    suministrosCargo: 'arrendatario',
    clausulaDesistimientoAnticipado: true,
    clausulasPersonalizadas: [],
    motivoBaja: params.motivoBaja,
    contratoOrigenId: params.contratoOrigenId,
    estado: params.esVigente ? 'FORMALIZADO_ACTIVO' : 'FINALIZADO',
    evaluacionAsegurabilidad: {
      dictamen: 'APTO_RECOMENDADO',
      scoreSolvencia: 0,
      ratioEsfuerzo: 0,
      ingresosNetosMensuales: 0,
      rentaMensual: params.rentaMensual,
      ingresosSobrantes: 0,
      antiguedadSuficiente: true,
      documentosValidadosCount: 0,
      documentosObligatoriosCompletos: false,
      puntosPositivos: [],
      factoresRiesgo: [],
      recomendaciones: [],
      primaEstimadaAnual: 0,
      primaEstimadaMensual: 0,
      coberturasSugeridas: {
        mesesImpago: 0,
        defensaJuridicaImporte: 0,
        actosVandalicosImporte: 0,
      },
    },
    actaEntregaLlaves: {
      fechaEntrega: params.fechaInicio,
      juegosLlavesVivienda: 1,
      juegosLlavesPortal: 1,
      juegosLlavesBuzon: 1,
      juegosLlavesGarajeTrastero: 0,
    },
    firmaArrendador: { firmado: true, fecha: params.fechaInicio },
    firmaArrendatario: { firmado: true, fecha: params.fechaInicio, firmanteNombre: params.nombre.trim() },
    fechaCreacion: ahora,
    fechaActualizacion: ahora,
    historial: [
      {
        id: `h_${Date.now()}`,
        fecha: ahora,
        autor: 'propietario',
        accion: params.esVigente ? 'Contrato activo registrado' : 'Contrato anterior registrado (AEAT)',
        detalle: params.nota,
      },
    ],
    registroCobros: params.cobros || [],
  };
}

export const GestionContratoHistoricoModal: React.FC<Props> = ({
  modo,
  abierto,
  onCerrar,
  inmuebles,
  inmuebleIdInicial,
  contrato,
  currentUser,
  onGuardarContrato,
  onExito,
}) => {
  const hoyISO = new Date().toISOString().slice(0, 10);
  const dialogo = useDialogoAccesible(
    { abierto, onCerrar },
    modo === 'HISTORICO'
      ? 'Registrar contrato anterior'
      : modo === 'ACTUALIZAR_RENTA'
      ? 'Actualizar renta'
      : modo === 'EDITAR_FECHAS'
      ? 'Modificar fechas del contrato'
      : 'Dar de baja y cambio de inquilino'
  );

  // Estado para HISTORICO
  const [inmuebleId, setInmuebleId] = useState(inmuebleIdInicial || inmuebles[0]?.id || '');
  const [nombreInq, setNombreInq] = useState('');
  const [dniInq, setDniInq] = useState('');
  const [telefonoInq, setTelefonoInq] = useState('');
  const [emailInq, setEmailInq] = useState('');
  const [cotitularNombre, setCotitularNombre] = useState('');
  const [cotitularDni, setCotitularDni] = useState('');
  const [renta, setRenta] = useState(contrato?.rentaMensual ? String(contrato.rentaMensual) : '');
  const [fechaInicio, setFechaInicio] = useState(`${new Date().getFullYear()}-01-01`);
  const [fechaFin, setFechaFin] = useState(hoyISO);
  const [modalidad, setModalidad] = useState<'completo' | 'habitaciones'>(
    contrato?.modalidadAlquiler === 'habitaciones' ? 'habitaciones' : 'completo'
  );
  const [marcarPagados, setMarcarPagados] = useState(true);

  // Estado para ACTUALIZAR_RENTA
  const [nuevaRenta, setNuevaRenta] = useState(
    contrato ? String(contrato.rentaMensual) : ''
  );
  const [fechaVigenciaRenta, setFechaVigenciaRenta] = useState(
    `${new Date().getFullYear() + 1}-01-01`
  );
  const [motivoRenta, setMotivoRenta] = useState('Actualización anual de renta (IPC / acuerdo)');

  // Estado para EDITAR_FECHAS
  const [fechaInicioEdit, setFechaInicioEdit] = useState(
    contrato?.fechaInicioContrato || `${new Date().getFullYear()}-01-01`
  );
  const [fechaFinEdit, setFechaFinEdit] = useState(contrato?.fechaFinContrato || '');
  const [abonadosAutomaticos, setAbonadosAutomaticos] = useState(true);

  // Estado para BAJA_REEMPLAZO
  const [fechaBaja, setFechaBaja] = useState(hoyISO);
  const [motivoBaja, setMotivoBaja] = useState('Fin de contrato / cambio de inquilino');
  const [crearReemplazo, setCrearReemplazo] = useState(true);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoDni, setNuevoDni] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [nuevoEmail, setNuevoEmail] = useState('');
  const [nuevaRentaReemplazo, setNuevaRentaReemplazo] = useState(
    contrato ? String(contrato.rentaMensual) : ''
  );
  const [fechaInicioReemplazo, setFechaInicioReemplazo] = useState(hoyISO);

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!abierto) return;
    setError('');
    if (contrato) {
      setFechaInicioEdit(contrato.fechaInicioContrato || `${new Date().getFullYear()}-01-01`);
      setFechaFinEdit(contrato.fechaFinContrato || '');
      setAbonadosAutomaticos(true);
      setNuevaRenta(String(contrato.rentaMensual || ''));
      setNuevaRentaReemplazo(String(contrato.rentaMensual || ''));
    }
    if (inmuebleIdInicial) {
      setInmuebleId(inmuebleIdInicial);
    }
  }, [abierto, modo, contrato, inmuebleIdInicial]);

  const inmuebleSeleccionado = useMemo(
    () => inmuebles.find((i) => i.id === (contrato?.inmuebleId || inmuebleId)),
    [inmuebles, contrato, inmuebleId]
  );

  const esContratoVigenteEdit = useMemo(
    () => (contrato ? esContratoActualmenteVigente(contrato) : true),
    [contrato]
  );

  const previewReajuste = useMemo(() => {
    if (modo !== 'EDITAR_FECHAS' || !contrato) return null;
    return previsualizarReajusteFechas(contrato, {
      fechaInicioContrato: fechaInicioEdit,
      fechaFinContrato: fechaFinEdit,
      darPorAbonadosMesesVencidos: abonadosAutomaticos,
    });
  }, [modo, contrato, fechaInicioEdit, fechaFinEdit, abonadosAutomaticos]);

  if (!abierto) return null;

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const ahora = new Date().toISOString();

      if (modo === 'HISTORICO') {
        const inm = inmuebles.find((i) => i.id === inmuebleId);
        if (!inm) throw new Error('Selecciona un inmueble.');
        const rentaNum = Number(renta);
        if (!nombreInq.trim()) throw new Error('Introduce el nombre del inquilino.');
        if (!Number.isFinite(rentaNum) || rentaNum <= 0) throw new Error('Introduce una renta mensual válida.');
        if (!fechaInicio || !fechaFin || fechaInicio > fechaFin) {
          throw new Error('La fecha de inicio debe ser anterior o igual a la fecha de fin.');
        }

        const nuevoId = `ctr_hist_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const propietarioScope = inm.propietarioId || inm.propietarioPrincipalId || currentUser?.propietarioId || '';
        const cobros = generarCobrosPagadosHistoricos(
          nuevoId,
          inm,
          `inq_hist_${nuevoId}`,
          nombreInq.trim(),
          dniInq.trim().toUpperCase(),
          fechaInicio,
          fechaFin,
          rentaNum,
          marcarPagados,
          propietarioScope
        );
        const nuevoContrato = crearContratoBase({
          id: nuevoId,
          inmueble: inm,
          propietarioId: propietarioScope,
          nombre: nombreInq,
          dni: dniInq,
          telefono: telefonoInq,
          email: emailInq,
          cotitularNombre,
          cotitularDni,
          rentaMensual: rentaNum,
          fechaInicio,
          fechaFin,
          esVigente: false,
          modalidadAlquiler: modalidad,
          cobros,
          nota: `Contrato anterior (${fechaInicio} a ${fechaFin}, ${formatEuro(rentaNum)}/mes) con ${cobros.length} mensualidades conservadas para AEAT.`,
          usuarioNombre: currentUser?.nombre,
        });
        await onGuardarContrato(nuevoContrato);
        onExito?.(`Contrato anterior de ${nombreInq.trim()} registrado (${cobros.length} periodos).`);
        onCerrar();
        return;
      }

      if (modo === 'ACTUALIZAR_RENTA' && contrato) {
        const rentaNum = Number(nuevaRenta);
        if (!Number.isFinite(rentaNum) || rentaNum <= 0) {
          throw new Error('Introduce una renta nueva válida.');
        }
        if (!fechaVigenciaRenta) throw new Error('Indica la fecha desde la que aplica la nueva renta.');

        const historialPrevio = Array.isArray(contrato.historialRentas) ? [...contrato.historialRentas] : [];
        // Si es el primer cambio registrado, conservamos la renta inicial como hito base.
        if (historialPrevio.length === 0 && contrato.fechaInicioContrato) {
          historialPrevio.push({
            id: `renta_base_${contrato.id}`,
            fechaVigencia: contrato.fechaInicioContrato,
            rentaMensual: contrato.rentaMensual,
            motivo: 'Renta inicial del contrato',
            registradoEn: ahora,
          });
        }
        const cambio: CambioRentaContrato = {
          id: `renta_${Date.now().toString(36)}`,
          fechaVigencia: fechaVigenciaRenta,
          rentaMensual: rentaNum,
          motivo: motivoRenta.trim() || undefined,
          registradoEn: ahora,
          registradoPor: currentUser?.nombre || 'Propietario',
        };
        const historialActualizado = [...historialPrevio, cambio].sort((a, b) =>
          a.fechaVigencia.localeCompare(b.fechaVigencia)
        );

        // Sincronizar únicamente recibos FUTUROS pendientes >= fecha de vigencia.
        const keyHash = `${fechaVigenciaRenta}_${rentaNum}`.replace(/[^a-z0-9]/gi, '');
        const { recibos: recibosSinc, cambios } = sincronizarImportesPrevistos(
          contrato.registroCobros || [],
          {
            rentaNueva: rentaNum,
            rentaAnterior: contrato.rentaMensual,
            fechaEfectividad: fechaVigenciaRenta,
            usuarioId: currentUser?.id || 'owner',
            usuarioNombre: currentUser?.nombre || 'Propietario',
            ahora,
            idempotencyKeyHash: keyHash,
          }
        );

        const aplicaYa = fechaVigenciaRenta <= hoyISO;
        const actualizado: ContratoFormalizacion = {
          ...contrato,
          rentaMensual: aplicaYa ? rentaNum : contrato.rentaMensual,
          historialRentas: historialActualizado,
          registroCobros: recibosSinc,
          fechaActualizacion: ahora,
          historial: [
            ...(contrato.historial || []),
            {
              id: `h_${Date.now()}`,
              fecha: ahora,
              autor: 'propietario',
              accion: 'Actualización de renta programada',
              detalle: `${formatEuro(contrato.rentaMensual)} → ${formatEuro(rentaNum)}/mes desde ${fechaVigenciaRenta}. Recibos pasados intactos; ${cambios.length} recibo(s) futuro(s) actualizado(s).`,
            },
          ],
        };
        await onGuardarContrato(actualizado);
        onExito?.(
          aplicaYa
            ? `Renta actualizada a ${formatEuro(rentaNum)}/mes. Pagos anteriores conservados sin cambios.`
            : `Subida programada: ${formatEuro(rentaNum)}/mes desde ${fechaVigenciaRenta}. Los pagos anteriores siguen intactos.`
        );
        onCerrar();
        return;
      }

      if (modo === 'EDITAR_FECHAS' && contrato) {
        const res = reajustarFechasYCuotasContrato(contrato, {
          fechaInicioContrato: fechaInicioEdit,
          fechaFinContrato: fechaFinEdit,
          darPorAbonadosMesesVencidos: abonadosAutomaticos,
          usuarioId: currentUser?.id,
          usuarioNombre: currentUser?.nombre || currentUser?.email || 'Propietario',
          ahoraISO: ahora,
        });
        await onGuardarContrato(res.contratoActualizado);
        const partes: string[] = ['Fechas del contrato actualizadas'];
        if (res.mesesAbonados.length > 0) {
          partes.push(`${res.mesesAbonados.length} mes(es) dados por abonados`);
        } else if (res.mesesAnadidos.length > 0) {
          partes.push(`${res.mesesAnadidos.length} mes(es) añadidos`);
        }
        if (res.mesesDescontados.length > 0) {
          partes.push(`${res.mesesDescontados.length} mes(es) descontados`);
        }
        onExito?.(`${partes.join(' · ')}.`);
        onCerrar();
        return;
      }

      if (modo === 'BAJA_REEMPLAZO' && contrato) {
        if (!fechaBaja) throw new Error('Indica la fecha de baja / fin de contrato.');
        const inm = inmuebleSeleccionado;
        const nuevoIdReemplazo = crearReemplazo
          ? `ctr_rel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
          : undefined;

        // 1. Cerrar contrato saliente conservando absolutamente todos sus pagos y datos para Hacienda
        const saliente: ContratoFormalizacion = {
          ...contrato,
          esVigente: false,
          estado: 'FINALIZADO',
          fechaFinContrato: fechaBaja,
          motivoBaja: motivoBaja.trim() || 'Baja de inquilino',
          contratoDerivadoId: nuevoIdReemplazo,
          fechaActualizacion: ahora,
          historial: [
            ...(contrato.historial || []),
            {
              id: `h_${Date.now()}`,
              fecha: ahora,
              autor: 'propietario',
              accion: 'Baja de contrato (conservado para AEAT)',
              detalle: `Finalizado el ${fechaBaja}. Motivo: ${motivoBaja.trim() || '—'}. Se conservan todos los pagos y justificantes.`,
            },
          ],
        };
        await onGuardarContrato(saliente);

        // 2. Si procede, crear el nuevo contrato sustituto
        if (crearReemplazo && nuevoIdReemplazo) {
          const rentaNum = Number(nuevaRentaReemplazo);
          if (!nuevoNombre.trim()) throw new Error('Introduce el nombre del nuevo inquilino.');
          if (!Number.isFinite(rentaNum) || rentaNum <= 0) throw new Error('Introduce una renta válida para el nuevo contrato.');
          if (!inm) throw new Error('No se encontró la vivienda del contrato.');

          const entrante = crearContratoBase({
            id: nuevoIdReemplazo,
            inmueble: inm,
            propietarioId: contrato.propietarioId,
            nombre: nuevoNombre,
            dni: nuevoDni,
            telefono: nuevoTelefono,
            email: nuevoEmail,
            rentaMensual: rentaNum,
            fechaInicio: fechaInicioReemplazo || fechaBaja,
            esVigente: true,
            modalidadAlquiler: contrato.modalidadAlquiler === 'habitaciones' ? 'habitaciones' : 'completo',
            contratoOrigenId: contrato.id,
            nota: `Nuevo contrato tras baja de ${contrato.candidatoNombre} (${fechaBaja}).`,
            usuarioNombre: currentUser?.nombre,
          });
          await onGuardarContrato(entrante);
          onExito?.(`Baja registrada (${contrato.candidatoNombre} conservado para Hacienda) y nuevo contrato activo creado para ${nuevoNombre.trim()}.`);
        } else {
          onExito?.(`Baja registrada. Todos los datos y pagos de ${contrato.candidatoNombre} se conservan para Hacienda.`);
        }
        onCerrar();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <form
        ref={dialogo.refDialogo as React.RefObject<HTMLFormElement>}
        {...dialogo.propsDialogo}
        onSubmit={guardar}
        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200 dark:border-slate-700 max-w-xl w-full shadow-2xl overflow-hidden my-auto"
      >
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {modo === 'HISTORICO' && <History className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />}
            {modo === 'ACTUALIZAR_RENTA' && <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
            {modo === 'BAJA_REEMPLAZO' && <UserMinus className="w-5 h-5 text-amber-600 dark:text-amber-400" />}
            {modo === 'EDITAR_FECHAS' && <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />}
            <div>
              <h3 className="text-sm font-bold">
                {modo === 'HISTORICO' && 'Registrar contrato anterior (AEAT)'}
                {modo === 'ACTUALIZAR_RENTA' && 'Actualizar renta con fecha efectiva'}
                {modo === 'BAJA_REEMPLAZO' && 'Dar de baja / Cambio de inquilino'}
                {modo === 'EDITAR_FECHAS' && 'Modificar fechas del contrato'}
              </h3>
              {contrato && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {contrato.candidatoNombre} · {contrato.inmuebleNombre || inmuebleSeleccionado?.direccion}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 font-medium">
              {error}
            </div>
          )}

          {modo === 'HISTORICO' && (
            <>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Registra contratos ya finalizados para que todos los ingresos y datos de inquilinos anteriores queden guardados para la declaración de la renta y posibles revisiones de Hacienda.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Vivienda</span>
                  <select
                    value={inmuebleId}
                    onChange={(e) => setInmuebleId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {inmuebles.map((i) => (
                      <option key={i.id} value={i.id}>{i.direccion || i.nombre}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Inquilino titular *</span>
                  <input
                    required
                    value={nombreInq}
                    onChange={(e) => setNombreInq(e.target.value)}
                    placeholder="Nombre y apellidos"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">DNI / NIE</span>
                  <input
                    value={dniInq}
                    onChange={(e) => setDniInq(e.target.value)}
                    placeholder="12345678A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Cotitular (opcional)</span>
                  <input
                    value={cotitularNombre}
                    onChange={(e) => setCotitularNombre(e.target.value)}
                    placeholder="Nombre del segundo inquilino"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">DNI cotitular</span>
                  <input
                    value={cotitularDni}
                    onChange={(e) => setCotitularDni(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Fecha inicio *</span>
                  <input
                    type="date"
                    required
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Fecha fin *</span>
                  <input
                    type="date"
                    required
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Renta mensual (€) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={renta}
                    onChange={(e) => setRenta(e.target.value)}
                    placeholder="700"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Modalidad fiscal</span>
                  <select
                    value={modalidad}
                    onChange={(e) => setModalidad(e.target.value as 'completo' | 'habitaciones')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="completo">Vivienda completa (reducción IRPF)</option>
                    <option value="habitaciones">Por habitaciones (0% reducción IRPF)</option>
                  </select>
                </label>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marcarPagados}
                  onChange={(e) => setMarcarPagados(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold block text-slate-800 dark:text-slate-100">
                    Generar mensualidades entre ambas fechas como cobradas
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Útil si ya te abonaron ese periodo y quieres incluirlo en tus ingresos del año para la declaración.
                  </span>
                </span>
              </label>
            </>
          )}

          {modo === 'ACTUALIZAR_RENTA' && contrato && (
            <>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                Renta actual: <strong className="tabular-nums">{formatEuro(contrato.rentaMensual)}/mes</strong>. Los pagos anteriores y ya iniciados <strong>no se modifican ni se marcan como erróneos</strong>; la nueva cuota solo se aplica desde la fecha efectiva en adelante.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Nueva renta mensual (€) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={nuevaRenta}
                    onChange={(e) => setNuevaRenta(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Efectiva desde *
                  </span>
                  <input
                    type="date"
                    required
                    value={fechaVigenciaRenta}
                    onChange={(e) => setFechaVigenciaRenta(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="sm:col-span-2 block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Motivo / referencia</span>
                  <input
                    value={motivoRenta}
                    onChange={(e) => setMotivoRenta(e.target.value)}
                    placeholder="Ej. Actualización IPC enero 2027"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>

              {(contrato.historialRentas?.length ?? 0) > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span className="font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[10px]">
                    Historial de cuotas registradas
                  </span>
                  <div className="space-y-1">
                    {[...(contrato.historialRentas || [])]
                      .sort((a, b) => a.fechaVigencia.localeCompare(b.fechaVigencia))
                      .map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800"
                        >
                          <span className="text-slate-600 dark:text-slate-300">
                            Desde <strong>{h.fechaVigencia}</strong> {h.motivo ? `· ${h.motivo}` : ''}
                          </span>
                          <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatEuro(h.rentaMensual)}/mes
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}

          {modo === 'BAJA_REEMPLAZO' && contrato && (
            <>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                El contrato de <strong>{contrato.candidatoNombre}</strong> pasará a <strong>Finalizado (Histórico)</strong>. Todos sus pagos, recibos y datos se conservarán intactos para futuras declaraciones e inspecciones de Hacienda.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Fecha de baja / salida *</span>
                  <input
                    type="date"
                    required
                    value={fechaBaja}
                    onChange={(e) => {
                      setFechaBaja(e.target.value);
                      if (!fechaInicioReemplazo || fechaInicioReemplazo < e.target.value) {
                        setFechaInicioReemplazo(e.target.value);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Motivo de la baja</span>
                  <input
                    value={motivoBaja}
                    onChange={(e) => setMotivoBaja(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={crearReemplazo}
                  onChange={(e) => setCrearReemplazo(e.target.checked)}
                />
                <span className="font-semibold flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Registrar a la vez el nuevo contrato con el inquilino entrante
                </span>
              </label>

              {crearReemplazo && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20">
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Nuevo inquilino *</span>
                    <input
                      required={crearReemplazo}
                      value={nuevoNombre}
                      onChange={(e) => setNuevoNombre(e.target.value)}
                      placeholder="Nombre y apellidos"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">DNI / NIE</span>
                    <input
                      value={nuevoDni}
                      onChange={(e) => setNuevoDni(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Inicio nuevo contrato *</span>
                    <input
                      type="date"
                      required={crearReemplazo}
                      value={fechaInicioReemplazo}
                      onChange={(e) => setFechaInicioReemplazo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Nueva renta mensual (€) *</span>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required={crearReemplazo}
                      value={nuevaRentaReemplazo}
                      onChange={(e) => setNuevaRentaReemplazo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Teléfono</span>
                    <input
                      value={nuevoTelefono}
                      onChange={(e) => setNuevoTelefono(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Email</span>
                    <input
                      type="email"
                      value={nuevoEmail}
                      onChange={(e) => setNuevoEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                </div>
              )}
            </>
          )}

          {modo === 'EDITAR_FECHAS' && contrato && (
            <>
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 leading-relaxed">
                Estado del contrato:{' '}
                <strong>{esContratoVigenteEdit ? 'En vigor' : 'Finalizado / Histórico'}</strong> · Renta base:{' '}
                <strong className="tabular-nums">{formatEuro(contrato.rentaMensual)}/mes</strong>.
                <span className="block mt-1">
                  Si amplías las fechas se generarán los meses faltantes; si las reduces se descontarán los meses que queden fuera de ese rango. Los pagos o incidencias ya registrados dentro del rango se conservan intactos.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Fecha de inicio *</span>
                  <input
                    type="date"
                    required
                    value={fechaInicioEdit}
                    onChange={(e) => setFechaInicioEdit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Fecha de fin {esContratoVigenteEdit ? '(opcional si sigue en vigor)' : '*'}
                  </span>
                  <input
                    type="date"
                    required={!esContratoVigenteEdit}
                    value={fechaFinEdit}
                    onChange={(e) => setFechaFinEdit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  {esContratoVigenteEdit && fechaFinEdit && (
                    <button
                      type="button"
                      onClick={() => setFechaFinEdit('')}
                      className="text-[11px] font-semibold text-blue-600 hover:underline mt-0.5"
                    >
                      Quitar fecha de fin (sin vencimiento fijo)
                    </button>
                  )}
                </label>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={abonadosAutomaticos}
                  onChange={(e) => setAbonadosAutomaticos(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold block text-slate-800 dark:text-slate-100">
                    Dar por abonados automáticamente los meses vencidos / históricos que se añadan
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Marca los nuevos meses anteriores o en curso como cobrados; si detectas un impago en un mes concreto podrás ajustarlo después en Ingresos y Gastos.
                  </span>
                </span>
              </label>

              {previewReajuste && (
                previewReajuste.ok ? (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      Vista previa del recalculo ({previewReajuste.resumen.startYM} → {previewReajuste.resumen.endYM})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Conservados</span>
                        <span className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                          {previewReajuste.resumen.mesesConservados} mes(es)
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                        <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-300 block">Meses añadidos</span>
                        <span className="font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
                          +{previewReajuste.resumen.mesesAnadidos.length} ({previewReajuste.resumen.mesesAbonados.length} abonado(s))
                        </span>
                        {previewReajuste.resumen.importeAnadidoAbonado > 0 && (
                          <span className="block text-[11px] text-emerald-700 dark:text-emerald-300 tabular-nums">
                            +{formatEuro(previewReajuste.resumen.importeAnadidoAbonado)}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                        <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-300 block">Meses descontados</span>
                        <span className="font-bold text-amber-800 dark:text-amber-200 tabular-nums">
                          -{previewReajuste.resumen.mesesDescontados.length} mes(es)
                        </span>
                        {previewReajuste.resumen.importeDescontado > 0 && (
                          <span className="block text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
                            -{formatEuro(previewReajuste.resumen.importeDescontado)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200">
                    {previewReajuste.error}
                  </div>
                )
              )}
            </>
          )}
        </div>

        {/* Pie */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onCerrar}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || (modo === 'EDITAR_FECHAS' && previewReajuste !== null && !previewReajuste.ok)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {guardando
                ? 'Guardando…'
                : modo === 'HISTORICO'
                ? 'Guardar contrato anterior'
                : modo === 'ACTUALIZAR_RENTA'
                ? 'Guardar actualización'
                : modo === 'EDITAR_FECHAS'
                ? 'Guardar fechas y recalcular'
                : crearReemplazo
                ? 'Registrar baja y nuevo contrato'
                : 'Registrar baja'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
