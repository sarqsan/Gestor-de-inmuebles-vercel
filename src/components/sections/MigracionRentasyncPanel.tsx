/**
 * Asistente visual de migración de inmuebles desde JSON de RentaSync.
 * Siempre ejecuta primero un análisis puro (0 escrituras) con vista previa,
 * asignación explícita de propietarios (user1 / user2) y detección de anomalías.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileJson,
  Landmark,
  Paperclip,
  ReceiptText,
  ScrollText,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import type {
  CategoriaGasto,
  ContratoFormalizacion,
  Gasto,
  Inmueble,
  Propietario,
  UsuarioApp,
} from '../../types';
import {
  analizarJsonInmueblesRentasync,
  analizarMovimientosRentasync,
  aplicarMovimientosIngresoAContratosRentasync,
  construirContratoDesdePlanRentasync,
  construirGastoDesdeMovimientoRentasync,
  construirInmuebleDesdePlanRentasync,
  construirPrestamoDesdePlanRentasync,
  normalizarCuotasHistoricasAbonadas,
  reconciliarCobrosAnualizadosImportados,
  type MapeoPropietariosRentasync,
  type MovimientoRentasyncPlan,
  type ResultadoAnalisisMovimientosRentasync,
  type ResultadoAnalisisRentasync,
} from '../../lib/importExport/migracionRentasync';
import { getDoc } from 'firebase/firestore';
import {
  auth,
  db,
  doc,
  saveContratoFirestore,
  saveGastoFirestoreWithResult,
  saveInmuebleFirestore,
  savePrestamoFirestore,
  savePropietarioFirestore,
} from '../../lib/firebase';
import { generarIdTitularAmbito } from '../../lib/titularesModelo';
import { guardarTitularidad } from '../../lib/titularidadesFirestore';
import { mensajeDeErrorUsuario } from '../../feedback/mensajes';

interface Props {
  inmuebles: Inmueble[];
  propietarios: Propietario[];
  contratos?: ContratoFormalizacion[];
  gastos?: Gasto[];
  usuario?: UsuarioApp | null;
  onIrATitulares?: () => void;
}

const ETIQUETA_CATEGORIA_GASTO: Record<string, string> = {
  COMUNIDAD: 'Comunidad',
  IBI: 'IBI',
  IMPUESTOS_TASAS: 'Tasas / Basuras',
  SEGURO_HOGAR: 'Seguro hogar',
  SEGUROS: 'Seguro impago',
  MANTENIMIENTO_REPARACION: 'Mantenimiento',
  SUMINISTROS: 'Suministros',
  OTRO: 'Otro',
};

function labelCategoriaGasto(cat?: CategoriaGasto): string {
  if (!cat) return '—';
  return ETIQUETA_CATEGORIA_GASTO[cat] ?? cat;
}

interface ResumenMovimientos {
  gastos: number;
  ingresos: number;
  contratosActualizados: number;
  errores: string[];
}

interface ResumenImportacion {
  inmuebles: number;
  titularidades: number;
  contratosVigentes: number;
  contratosHistoricos: number;
  hipotecas: number;
  errores: string[];
}

export const MigracionRentasyncPanel: React.FC<Props> = ({
  inmuebles,
  propietarios,
  contratos = [],
  gastos = [],
  usuario,
  onIrATitulares,
}) => {
  const [pasoActivo, setPasoActivo] = useState<'inmuebles' | 'movimientos'>('inmuebles');
  const inputRef = useRef<HTMLInputElement>(null);
  const inputMovRef = useRef<HTMLInputElement>(null);

  // Estado Paso 1: Inmuebles
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [analisis, setAnalisis] = useState<ResultadoAnalisisRentasync | null>(null);
  const [seleccion, setSeleccion] = useState<Record<string, boolean>>({});
  const [mapeo, setMapeo] = useState<MapeoPropietariosRentasync>({
    user1: propietarios[0]?.id || usuario?.propietarioId || '',
    user2: propietarios[1]?.id || propietarios[0]?.id || usuario?.propietarioId || '',
  });
  const [incluirTitularidades, setIncluirTitularidades] = useState(true);
  const [incluirContratosVigentes, setIncluirContratosVigentes] = useState(true);
  const [incluirHistoricos, setIncluirHistoricos] = useState(true);
  const [incluirHipotecas, setIncluirHipotecas] = useState(true);
  const [usarFechaRegistroComoCompra, setUsarFechaRegistroComoCompra] = useState(false);
  const [importando, setImportando] = useState(false);
  const [resumen, setResumen] = useState<ResumenImportacion | null>(null);

  // Estado Paso 2: Gastos e ingresos
  const [nombreArchivoMov, setNombreArchivoMov] = useState('');
  const [textoJsonMov, setTextoJsonMov] = useState('');
  const [analisisMov, setAnalisisMov] = useState<ResultadoAnalisisMovimientosRentasync | null>(null);
  const [seleccionMov, setSeleccionMov] = useState<Record<string, boolean>>({});
  const [filtroMov, setFiltroMov] = useState<'todos' | 'gasto' | 'ingreso' | 'avisos'>('todos');
  const [importandoMov, setImportandoMov] = useState(false);
  const [resumenMov, setResumenMov] = useState<ResumenMovimientos | null>(null);

  // Carga directa 1 clic con los dos archivos ya subidos (Santiago = user1, Yolanda = user2)
  const [cargandoDirecto, setCargandoDirecto] = useState(false);
  const [progresoDirecto, setProgresoDirecto] = useState('');
  const [resumenDirecto, setResumenDirecto] = useState<{
    inmuebles: number;
    titularidades: number;
    contratos: number;
    hipotecas: number;
    gastos: number;
    ingresos: number;
    titularesCreados: string[];
    errores: string[];
  } | null>(null);

  const propietariosDisponibles = useMemo(() => propietarios, [propietarios]);

  const requiereUser1 = useMemo(
    () =>
      Boolean(
        analisis?.planes.some(
          (p) => seleccion[p.origenId] && p.titularidades.some((t) => t.claveOrigen === 'user1')
        )
      ),
    [analisis, seleccion]
  );

  const requiereUser2 = useMemo(
    () =>
      Boolean(
        analisis?.planes.some(
          (p) => seleccion[p.origenId] && p.titularidades.some((t) => t.claveOrigen === 'user2')
        )
      ),
    [analisis, seleccion]
  );

  const seleccionados = useMemo(
    () => (analisis?.planes ?? []).filter((p) => seleccion[p.origenId]),
    [analisis, seleccion]
  );

  const mapeoValido =
    seleccionados.length > 0 &&
    (!requiereUser1 || Boolean(mapeo.user1)) &&
    (!requiereUser2 || Boolean(mapeo.user2));

  const manejarArchivo = async (file: File | null) => {
    if (!file) return;
    setResumen(null);
    setNombreArchivo(file.name);
    const texto = await file.text();
    const res = analizarJsonInmueblesRentasync(texto, inmuebles);
    setAnalisis(res);
    const nuevaSeleccion: Record<string, boolean> = {};
    res.planes.forEach((p) => {
      nuevaSeleccion[p.origenId] = true;
    });
    setSeleccion(nuevaSeleccion);
    setMapeo((prev) => ({
      user1: prev.user1 || propietarios[0]?.id || usuario?.propietarioId || '',
      user2: prev.user2 || propietarios[1]?.id || propietarios[0]?.id || usuario?.propietarioId || '',
    }));
  };

  const resolverPropietarioCuentaAutoritativo = async (): Promise<string | undefined> => {
    const fbUser = auth.currentUser;
    if (fbUser?.email?.toLowerCase() === 'sarqsan2@gmail.com') {
      return undefined;
    }
    if (fbUser?.uid) {
      try {
        const snap = await getDoc(doc(db, 'usuarios_auth', fbUser.uid));
        if (snap.exists()) {
          const data = snap.data() as { tipoPerfil?: unknown; propietarioId?: unknown };
          if (
            data.tipoPerfil === 'PROPIETARIO' &&
            typeof data.propietarioId === 'string' &&
            data.propietarioId.trim()
          ) {
            return data.propietarioId.trim();
          }
        }
      } catch {
        // Fallback al perfil cargado en memoria si la lectura falla.
      }
    }
    return usuario?.tipoPerfil === 'PROPIETARIO' && usuario.propietarioId
      ? usuario.propietarioId.trim()
      : undefined;
  };

  const ejecutarImportacion = async () => {
    if (!analisis || !mapeoValido) return;
    setImportando(true);
    setResumen(null);
    const fechaHoyISO = new Date().toISOString().slice(0, 10);
    const scopePropId = await resolverPropietarioCuentaAutoritativo();
    const resultado: ResumenImportacion = {
      inmuebles: 0,
      titularidades: 0,
      contratosVigentes: 0,
      contratosHistoricos: 0,
      hipotecas: 0,
      errores: [],
    };

    try {
      const propietariosPorId = Object.fromEntries(propietariosDisponibles.map((p) => [p.id, p]));
      for (const plan of seleccionados) {
        try {
          const inmueble = construirInmuebleDesdePlanRentasync(plan, mapeo, {
            guardarFechaRegistroComoCompra: usarFechaRegistroComoCompra,
            fechaHoyISO,
            propietarioCuentaId: scopePropId,
            propietariosPorId,
          });
          await saveInmuebleFirestore(inmueble, { lanzarError: true });
          resultado.inmuebles += 1;

          if (incluirTitularidades) {
            for (const tit of plan.titularidades) {
              const propId = mapeo[tit.claveOrigen];
              if (!propId) continue;
              const prop = propietariosDisponibles.find((x) => x.id === propId);
              const okTit = await guardarTitularidad({
                inmuebleId: inmueble.id,
                propietarioId: propId,
                propietarioNombre: prop?.nombre,
                porcentaje: tit.porcentaje,
                fechaInicio: fechaHoyISO,
                actor: { id: usuario?.id, nombre: usuario?.nombre },
              });
              if (okTit) resultado.titularidades += 1;
              else resultado.errores.push(`No se pudo crear la titularidad (${tit.porcentaje} %) en «${plan.direccion}».`);
            }
          }

          const propPrincipalIdReal = mapeo[plan.ownerPrincipalKey] || mapeo.user1 || mapeo.user2;
          const propPrincipal = propietariosDisponibles.find(
            (x) => x.id === (propPrincipalIdReal || inmueble.propietarioPrincipalId || inmueble.propietarioId)
          );

          if (incluirContratosVigentes && plan.contratoVigente) {
            const ctr = construirContratoDesdePlanRentasync(
              plan,
              plan.contratoVigente,
              inmueble,
              propPrincipal,
              fechaHoyISO
            );
            await saveContratoFirestore(ctr);
            resultado.contratosVigentes += 1;
          }

          if (incluirHistoricos && plan.contratosHistoricos.length > 0) {
            for (const hist of plan.contratosHistoricos) {
              if (hist.fechasInvertidas) {
                resultado.errores.push(
                  `${plan.direccion}: contrato histórico de «${hist.titular.nombre}» omitido por fechas invertidas (${hist.fechaInicio || '?'} > ${hist.fechaFin || '?'}). Regístralo manualmente desde Contratos → Contrato anterior.`
                );
                continue;
              }
              const ctrHist = construirContratoDesdePlanRentasync(
                plan,
                hist,
                inmueble,
                propPrincipal,
                fechaHoyISO
              );
              await saveContratoFirestore(ctrHist);
              resultado.contratosHistoricos += 1;
            }
          }

          if (incluirHipotecas && plan.prestamo) {
            const prest = construirPrestamoDesdePlanRentasync(plan, inmueble);
            if (prest) {
              await savePrestamoFirestore(prest, { lanzarError: true });
              resultado.hipotecas += 1;
            }
          }
        } catch (err) {
          resultado.errores.push(
            `${plan.direccion}: ${mensajeDeErrorUsuario(err, 'No se pudo completar la importación de esta vivienda.')}`
          );
        }
      }
      setResumen(resultado);
    } finally {
      setImportando(false);
    }
  };

  const movimientosSeleccionables = useMemo(() => {
    const lista = analisisMov?.movimientos ?? [];
    return lista.filter((m) =>
      m.tipo === 'gasto'
        ? Boolean(m.inmuebleIdDestino)
        : Boolean(m.inmuebleIdDestino && m.contratoIdDestino)
    );
  }, [analisisMov]);

  const movimientosSeleccionados = useMemo(
    () => movimientosSeleccionables.filter((m) => seleccionMov[m.idSugerido]),
    [movimientosSeleccionables, seleccionMov]
  );

  const movimientosVisibles = useMemo(() => {
    const lista = analisisMov?.movimientos ?? [];
    if (filtroMov === 'gasto') return lista.filter((m) => m.tipo === 'gasto');
    if (filtroMov === 'ingreso') return lista.filter((m) => m.tipo === 'ingreso');
    if (filtroMov === 'avisos') return lista.filter((m) => m.avisos.length > 0);
    return lista;
  }, [analisisMov, filtroMov]);

  const aplicarAnalisisMovimientos = (texto: string) => {
    const fechaHoyISO = new Date().toISOString().slice(0, 10);
    const res = analizarMovimientosRentasync(texto, inmuebles, contratos, fechaHoyISO, gastos);
    setAnalisisMov(res);
    const nuevaSel: Record<string, boolean> = {};
    res.movimientos.forEach((m) => {
      const listo =
        m.tipo === 'gasto'
          ? Boolean(m.inmuebleIdDestino)
          : Boolean(m.inmuebleIdDestino && m.contratoIdDestino);
      nuevaSel[m.idSugerido] = listo && !m.yaExiste;
    });
    setSeleccionMov(nuevaSel);
  };

  const manejarArchivoMov = async (file: File | null) => {
    if (!file) return;
    setResumenMov(null);
    setFiltroMov('todos');
    setNombreArchivoMov(file.name);
    const texto = await file.text();
    setTextoJsonMov(texto);
    aplicarAnalisisMovimientos(texto);
  };

  const ejecutarImportacionMovimientos = async () => {
    if (!analisisMov || movimientosSeleccionados.length === 0) return;
    setImportandoMov(true);
    setResumenMov(null);
    const resultado: ResumenMovimientos = {
      gastos: 0,
      ingresos: 0,
      contratosActualizados: 0,
      errores: [],
    };
    const inmueblesPorId = new Map<string, Inmueble>(inmuebles.map((i) => [i.id, i]));
    const contratosPorId = new Map<string, ContratoFormalizacion>(contratos.map((c) => [c.id, c]));
    const movsIngresoValidos: MovimientoRentasyncPlan[] = [];

    try {
      for (const mov of movimientosSeleccionados) {
        const inmueble = mov.inmuebleIdDestino ? inmueblesPorId.get(mov.inmuebleIdDestino) : undefined;
        if (!inmueble) {
          resultado.errores.push(`«${mov.concepto}»: no se encontró la vivienda destino.`);
          continue;
        }
        if (mov.tipo === 'gasto') {
          const gasto = construirGastoDesdeMovimientoRentasync(mov, inmueble);
          if (!gasto) {
            resultado.errores.push(`«${mov.concepto}»: falta propietario en la vivienda.`);
            continue;
          }
          const writeRes = await saveGastoFirestoreWithResult(gasto);
          if (writeRes.ok) {
            resultado.gastos += 1;
          } else {
            const err = writeRes.ok === false ? writeRes.error : undefined;
            resultado.errores.push(
              `«${mov.concepto}»: ${mensajeDeErrorUsuario(err, 'No se pudo guardar el gasto.')}`
            );
          }
        } else {
          if (!mov.contratoIdDestino || !contratosPorId.has(mov.contratoIdDestino)) {
            resultado.errores.push(`«${mov.concepto}»: falta contrato vigente en «${inmueble.direccion}».`);
            continue;
          }
          movsIngresoValidos.push(mov);
        }
      }

      const fechaHoyISO = new Date().toISOString().slice(0, 10);
      const inmueblesConMovs = new Set(
        movimientosSeleccionados.map((m) => m.inmuebleIdDestino).filter((id): id is string => Boolean(id))
      );

      const resIngresos = aplicarMovimientosIngresoAContratosRentasync({
        contratos,
        movimientosIngreso: movsIngresoValidos,
        inmueblesPorId,
        fechaHoyISO,
      });
      resultado.ingresos = resIngresos.ingresosAplicados;

      const modificadosMap = new Map<string, ContratoFormalizacion>(
        resIngresos.contratosModificados.map((c) => [c.id, c])
      );

      // Cualquier contrato restante de las viviendas importadas con cuotas vencidas pendientes
      for (const contrato of resIngresos.contratosActualizados) {
        if (modificadosMap.has(contrato.id)) continue;
        if (!inmueblesConMovs.has(contrato.inmuebleId)) continue;
        const { contrato: norm, actualizados } = normalizarCuotasHistoricasAbonadas(contrato, fechaHoyISO);
        if (actualizados > 0) {
          modificadosMap.set(norm.id, norm);
        }
      }

      // Reconciliar también posibles importaciones previas con apuntes anualizados
      const contratosParaReconciliar = resIngresos.contratosActualizados.map(
        (c) => modificadosMap.get(c.id) ?? c
      );
      const reconcil = reconciliarCobrosAnualizadosImportados(contratosParaReconciliar);
      for (const ctrMod of reconcil.contratosModificados) {
        modificadosMap.set(ctrMod.id, ctrMod);
      }

      for (const ctrMod of modificadosMap.values()) {
        try {
          await saveContratoFirestore(ctrMod);
          resultado.contratosActualizados += 1;
        } catch (err) {
          resultado.errores.push(
            `Contrato ${ctrMod.inmuebleDireccion || ctrMod.id}: ${mensajeDeErrorUsuario(
              err,
              'No se pudieron guardar los ingresos de alquiler.'
            )}`
          );
        }
      }

      setResumenMov(resultado);
    } finally {
      setImportandoMov(false);
    }
  };

  const ejecutarCargaDirecta = async () => {
    setCargandoDirecto(true);
    setResumenDirecto(null);
    setProgresoDirecto('Leyendo archivos ya subidos…');

    const res = {
      inmuebles: 0,
      titularidades: 0,
      contratos: 0,
      hipotecas: 0,
      gastos: 0,
      ingresos: 0,
      titularesCreados: [] as string[],
      errores: [] as string[],
    };

    try {
      const [respInm, respMov] = await Promise.all([
        fetch('/assets/aistudio/inmuebles_rentasync_2026-12-14_1bfe68a0.json'),
        fetch('/assets/aistudio/gastos_e_ingresos_Todos_Inmuebles_Todas_Anualidades_2026-12-14_57493df0.json'),
      ]);
      if (!respInm.ok) throw new Error('No se encontró el archivo de inmuebles en la app.');
      if (!respMov.ok) throw new Error('No se encontró el archivo de gastos e ingresos en la app.');
      const [textoInm, textoMov] = await Promise.all([respInm.text(), respMov.text()]);

      const fechaHoyISO = new Date().toISOString().slice(0, 10);
      const ahora = new Date().toISOString();
      const scopePropId = await resolverPropietarioCuentaAutoritativo();

      // Resolver o crear fichas de Santiago (user1) y Yolanda (user2)
      const listaProps = [...propietariosDisponibles];
      const existentesIds = new Set(listaProps.map((p) => p.id));

      const normalizarNombre = (s?: string) =>
        (s || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

      const resolverOCrearTitular = async (nombreBuscado: string, esCuentaFallback: boolean): Promise<Propietario> => {
        const needle = normalizarNombre(nombreBuscado);
        const candidatos = listaProps.filter((p) => normalizarNombre(p.nombre).includes(needle));
        if (candidatos.length > 0) {
          candidatos.sort((a, b) => {
            if (scopePropId) {
              if (a.id === scopePropId && b.id !== scopePropId) return -1;
              if (b.id === scopePropId && a.id !== scopePropId) return 1;
            }
            const aNif = (a.nifCif || '').trim() ? 1 : 0;
            const bNif = (b.nifCif || '').trim() ? 1 : 0;
            if (aNif !== bNif) return bNif - aNif;
            return (b.nombre || '').length - (a.nombre || '').length;
          });
          return candidatos[0];
        }
        if (esCuentaFallback && scopePropId) {
          const porId = listaProps.find((p) => p.id === scopePropId);
          if (porId) return porId;
        }
        setProgresoDirecto(`Creando ficha de titular «${nombreBuscado}»…`);
        const nuevoId = generarIdTitularAmbito({ existentes: existentesIds });
        existentesIds.add(nuevoId);
        const nuevo: Propietario = {
          id: nuevoId,
          nombre: nombreBuscado,
          nifCif: '',
          tipoPropietario: 'persona_fisica',
          telefono: '',
          email: '',
          direccion: '',
          ciudad: '',
          codigoPostal: '',
          cuentasBancarias: [],
          fechaCreacion: ahora,
          fechaActualizacion: ahora,
          ...(scopePropId ? { ambitoPropietarioId: scopePropId } : {}),
        };
        await savePropietarioFirestore(nuevo);
        listaProps.push(nuevo);
        res.titularesCreados.push(nombreBuscado);
        return nuevo;
      };

      const propSantiago = await resolverOCrearTitular('Santiago', false);
      const propYolanda = await resolverOCrearTitular('Yolanda', true);
      const mapeoDirecto: MapeoPropietariosRentasync = {
        user1: propSantiago.id,
        user2: propYolanda.id,
      };

      // Paso 1: Inmuebles, titularidades, contratos e hipotecas
      const anInm = analizarJsonInmueblesRentasync(textoInm, inmuebles);
      if (!anInm.ok) throw new Error(anInm.error || 'El archivo de inmuebles no es válido.');

      const inmueblesFrescos: Inmueble[] = [...inmuebles];
      const contratosFrescos: ContratoFormalizacion[] = [...contratos];
      const upsertInmueble = (inm: Inmueble) => {
        const idx = inmueblesFrescos.findIndex((x) => x.id === inm.id);
        if (idx >= 0) inmueblesFrescos[idx] = inm;
        else inmueblesFrescos.push(inm);
      };
      const upsertContrato = (ctr: ContratoFormalizacion) => {
        const idx = contratosFrescos.findIndex((x) => x.id === ctr.id);
        if (idx >= 0) contratosFrescos[idx] = ctr;
        else contratosFrescos.push(ctr);
      };

      const propietariosPorId = Object.fromEntries(listaProps.map((p) => [p.id, p]));
      for (let i = 0; i < anInm.planes.length; i++) {
        const plan = anInm.planes[i];
        setProgresoDirecto(`Guardando vivienda ${i + 1}/${anInm.planes.length}: ${plan.direccion}…`);
        try {
          const inmueble = construirInmuebleDesdePlanRentasync(plan, mapeoDirecto, {
            guardarFechaRegistroComoCompra: false,
            fechaHoyISO,
            propietarioCuentaId: scopePropId,
            propietariosPorId,
          });
          await saveInmuebleFirestore(inmueble, { lanzarError: true });
          upsertInmueble(inmueble);
          res.inmuebles += 1;

          for (const tit of plan.titularidades) {
            const propId = mapeoDirecto[tit.claveOrigen];
            const propObj = listaProps.find((x) => x.id === propId);
            const okTit = await guardarTitularidad({
              inmuebleId: inmueble.id,
              propietarioId: propId,
              propietarioNombre: propObj?.nombre,
              porcentaje: tit.porcentaje,
              fechaInicio: fechaHoyISO,
              actor: { id: usuario?.id, nombre: usuario?.nombre },
            });
            if (okTit) res.titularidades += 1;
            else res.errores.push(`Titularidad ${tit.porcentaje}% en «${plan.direccion}»: no se pudo actualizar.`);
          }

          const propPrincipalIdReal = mapeoDirecto[plan.ownerPrincipalKey] || mapeoDirecto.user1 || mapeoDirecto.user2;
          const propPrincipal = listaProps.find(
            (x) => x.id === (propPrincipalIdReal || inmueble.propietarioPrincipalId || inmueble.propietarioId)
          );

          if (plan.contratoVigente) {
            const ctr = construirContratoDesdePlanRentasync(
              plan,
              plan.contratoVigente,
              inmueble,
              propPrincipal,
              fechaHoyISO
            );
            const ctrExist = contratosFrescos.find((x) => x.id === ctr.id);
            const ctrPersistir =
              ctrExist && ctrExist.registroCobros && ctrExist.registroCobros.length > 0
                ? { ...ctr, registroCobros: ctrExist.registroCobros }
                : ctr;
            await saveContratoFirestore(ctrPersistir);
            upsertContrato(ctrPersistir);
            res.contratos += 1;
          }

          for (const hist of plan.contratosHistoricos) {
            if (hist.fechasInvertidas) continue;
            const ctrHist = construirContratoDesdePlanRentasync(
              plan,
              hist,
              inmueble,
              propPrincipal,
              fechaHoyISO
            );
            const ctrHistExist = contratosFrescos.find((x) => x.id === ctrHist.id);
            const ctrHistPersistir =
              ctrHistExist && ctrHistExist.registroCobros && ctrHistExist.registroCobros.length > 0
                ? { ...ctrHist, registroCobros: ctrHistExist.registroCobros }
                : ctrHist;
            await saveContratoFirestore(ctrHistPersistir);
            upsertContrato(ctrHistPersistir);
            res.contratos += 1;
          }

          if (plan.prestamo) {
            const prest = construirPrestamoDesdePlanRentasync(plan, inmueble);
            if (prest) {
              await savePrestamoFirestore(prest, { lanzarError: true });
              res.hipotecas += 1;
            }
          }
        } catch (err) {
          const code = (err as { code?: string })?.code;
          const baseMsg = mensajeDeErrorUsuario(err, 'No se pudo completar esta vivienda.');
          res.errores.push(
            `${plan.direccion}: ${code ? `${baseMsg} (${code})` : baseMsg}`
          );
        }
      }

      // Paso 2: Gastos e ingresos usando los inmuebles y contratos recién guardados
      setProgresoDirecto('Analizando gastos e ingresos…');
      const anMov = analizarMovimientosRentasync(textoMov, inmueblesFrescos, contratosFrescos, fechaHoyISO, gastos);
      if (!anMov.ok) {
        res.errores.push(anMov.error || 'El archivo de movimientos no es válido.');
      } else {
        const inmueblesPorId = new Map(inmueblesFrescos.map((i) => [i.id, i]));
        const contratosPorId = new Map(contratosFrescos.map((c) => [c.id, c]));

        const movsGasto = anMov.movimientos.filter((m) => m.tipo === 'gasto');
        const movsIngreso = anMov.movimientos.filter((m) => m.tipo === 'ingreso');

        for (let i = 0; i < movsGasto.length; i++) {
          const mov = movsGasto[i];
          setProgresoDirecto(`Guardando gasto ${i + 1}/${movsGasto.length}: ${mov.concepto}…`);
          const inm = mov.inmuebleIdDestino ? inmueblesPorId.get(mov.inmuebleIdDestino) : undefined;
          if (!inm) {
            res.errores.push(`Gasto «${mov.concepto}»: no se encontró la vivienda destino.`);
            continue;
          }
          const gasto = construirGastoDesdeMovimientoRentasync(mov, inm);
          if (!gasto) {
            res.errores.push(`Gasto «${mov.concepto}»: falta propietario en la vivienda.`);
            continue;
          }
          const writeRes = await saveGastoFirestoreWithResult(gasto);
          if (writeRes.ok) res.gastos += 1;
          else {
            const err = writeRes.ok === false ? writeRes.error : undefined;
            res.errores.push(`Gasto «${mov.concepto}»: ${mensajeDeErrorUsuario(err, 'No se pudo guardar.')}`);
          }
        }

        const movsIngresoValidos: MovimientoRentasyncPlan[] = [];
        for (const mov of movsIngreso) {
          if (!mov.contratoIdDestino || !contratosPorId.has(mov.contratoIdDestino)) {
            res.errores.push(`Ingreso «${mov.concepto}» (${mov.inmuebleDireccion || mov.propertyIdOrigen}): sin contrato vigente.`);
            continue;
          }
          movsIngresoValidos.push(mov);
        }

        const resIngresos = aplicarMovimientosIngresoAContratosRentasync({
          contratos: contratosFrescos,
          movimientosIngreso: movsIngresoValidos,
          inmueblesPorId,
          fechaHoyISO,
        });
        res.ingresos = resIngresos.ingresosAplicados;

        const reconcilDirecto = reconciliarCobrosAnualizadosImportados(resIngresos.contratosActualizados);
        const modificadosDirectos = new Map<string, ContratoFormalizacion>(
          resIngresos.contratosModificados.map((c) => [c.id, c])
        );
        for (const cMod of reconcilDirecto.contratosModificados) {
          modificadosDirectos.set(cMod.id, cMod);
        }

        let ctrIdx = 0;
        const listaModificados = Array.from(modificadosDirectos.values());
        for (const ctrMod of listaModificados) {
          ctrIdx += 1;
          setProgresoDirecto(`Guardando ingresos del contrato ${ctrIdx}/${listaModificados.length}…`);
          try {
            await saveContratoFirestore(ctrMod);
          } catch (err) {
            res.errores.push(
              `Ingresos en ${ctrMod.inmuebleDireccion || ctrMod.id}: ${mensajeDeErrorUsuario(err, 'No se pudieron guardar.')}`
            );
          }
        }
      }

      setProgresoDirecto('');
      setResumenDirecto(res);
    } catch (err) {
      setProgresoDirecto('');
      res.errores.push(mensajeDeErrorUsuario(err, 'No se pudo completar la carga directa.'));
      setResumenDirecto(res);
    } finally {
      setCargandoDirecto(false);
    }
  };

  return (
    <div className="bg-white border border-indigo-200 rounded-2xl p-5 shadow-xs space-y-4">
      {/* Carga directa en 1 clic con los archivos ya subidos (Santiago = user1, Yolanda = user2) */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-indigo-50 border border-emerald-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Carga directa de tus archivos ya subidos (Santiago y Yolanda)
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Importa de una sola vez tus <strong>7 inmuebles</strong> (con sus contratos e hipotecas) y los{' '}
              <strong>40 movimientos</strong> (33 gastos y 7 ingresos). Asignación automática:{' '}
              <strong>user1 = Santiago</strong> · <strong>user2 = Yolanda</strong>.
            </p>
          </div>
          <button
            type="button"
            disabled={cargandoDirecto}
            onClick={() => void ejecutarCargaDirecta()}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{cargandoDirecto ? 'Cargando datos…' : 'Cargar ahora (1 clic)'}</span>
          </button>
        </div>

        {progresoDirecto && (
          <p className="text-xs font-semibold text-indigo-700">{progresoDirecto}</p>
        )}

        {resumenDirecto && (
          <div
            className={`p-3 rounded-xl border text-xs space-y-1.5 ${
              resumenDirecto.errores.length === 0
                ? 'bg-emerald-100/70 border-emerald-300 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <p className="font-bold">
              Carga finalizada: {resumenDirecto.inmuebles} inmueble(s), {resumenDirecto.titularidades}{' '}
              titularidad(es), {resumenDirecto.contratos} contrato(s), {resumenDirecto.hipotecas} hipoteca(s),{' '}
              {resumenDirecto.gastos} gasto(s) y {resumenDirecto.ingresos} ingreso(s).
            </p>
            {resumenDirecto.titularesCreados.length > 0 && (
              <p>Titulares creados automáticamente: {resumenDirecto.titularesCreados.join(', ')}.</p>
            )}
            {resumenDirecto.errores.length > 0 && (
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {resumenDirecto.errores.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <FileJson className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Migración completa desde RentaSync (2 pasos)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Importa primero tus <strong>inmuebles</strong> (Paso 1) y después sus{' '}
              <strong>gastos e ingresos</strong> (Paso 2), para que cada movimiento quede enlazado
              automáticamente a su vivienda y contrato.
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setPasoActivo('inmuebles')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              pasoActivo === 'inmuebles'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>1. Inmuebles</span>
          </button>
          <button
            type="button"
            onClick={() => setPasoActivo('movimientos')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              pasoActivo === 'movimientos'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>2. Gastos e ingresos</span>
          </button>
        </div>
      </div>

      {pasoActivo === 'inmuebles' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[11px] text-slate-600">
              Trae viviendas, titularidades (<strong>user1 / user2</strong>), contratos con 1.er y 2.º
              inquilino, gastos de compra, % suelo, valoraciones anuales e hipotecas.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{nombreArchivo ? 'Cambiar JSON' : 'Subir JSON de inmuebles'}</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void manejarArchivo(f);
                e.target.value = '';
              }}
            />
          </div>

          {nombreArchivo && (
            <p className="text-[11px] text-slate-500">
              Archivo cargado: <strong className="text-slate-700">{nombreArchivo}</strong>
            </p>
          )}

      {analisis && !analisis.ok && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{analisis.error}</span>
        </div>
      )}

      {analisis && analisis.ok && (
        <div className="space-y-4">
          {/* Resumen KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-lg font-extrabold text-slate-900">{analisis.totales.inmuebles}</div>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Inmuebles</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-lg font-extrabold text-emerald-700">{analisis.totales.contratosVigentes}</div>
              <div className="text-[10px] font-semibold text-emerald-700 uppercase">Contratos vigentes</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-lg font-extrabold text-slate-800">{analisis.totales.contratosHistoricos}</div>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Históricos</div>
            </div>
            <div className="p-2.5 rounded-xl bg-violet-50 border border-violet-200">
              <div className="text-lg font-extrabold text-violet-700">{analisis.totales.hipotecas}</div>
              <div className="text-[10px] font-semibold text-violet-700 uppercase">Hipotecas</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 col-span-2 sm:col-span-1">
              <div className="text-lg font-extrabold text-amber-700">{analisis.totales.conAvisosCriticos}</div>
              <div className="text-[10px] font-semibold text-amber-700 uppercase">Revisar</div>
            </div>
          </div>

          {analisis.avisosGlobales.map((a) => (
            <div key={a.codigo} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{a.mensaje}</span>
            </div>
          ))}

          {/* Mapeo obligatorio de user1 / user2 */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Asigna a quién corresponden user1 y user2</span>
              </div>
              {onIrATitulares && (
                <button
                  type="button"
                  onClick={onIrATitulares}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Añadir o gestionar titulares</span>
                </button>
              )}
            </div>
            {propietariosDisponibles.length === 1 && (
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Solo hay un titular visible en esta cuenta. Si el archivo tiene copropietario o gestionas inmuebles de otra persona, añade su ficha desde{' '}
                <strong>{usuario?.tipoPerfil === 'PROPIETARIO' ? 'Titulares e IBAN' : 'Propietarios / Titulares'}</strong>{' '}
                y vuelve aquí: aparecerá en los desplegables.
              </p>
            )}
            {propietariosDisponibles.length === 0 ? (
              <p className="text-xs text-rose-700">
                Crea primero al menos un propietario en la sección Propietarios antes de importar.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rs-map-user1" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    user1 en el archivo
                  </label>
                  <select
                    id="rs-map-user1"
                    value={mapeo.user1}
                    onChange={(e) => setMapeo((p) => ({ ...p, user1: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="">Selecciona propietario...</option>
                    {propietariosDisponibles.map((prop) => (
                      <option key={prop.id} value={prop.id}>
                        {prop.nombre} ({prop.nifCif || 'sin NIF'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rs-map-user2" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    user2 en el archivo
                  </label>
                  <select
                    id="rs-map-user2"
                    value={mapeo.user2}
                    onChange={(e) => setMapeo((p) => ({ ...p, user2: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="">Selecciona propietario...</option>
                    {propietariosDisponibles.map((prop) => (
                      <option key={prop.id} value={prop.id}>
                        {prop.nombre} ({prop.nifCif || 'sin NIF'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={incluirTitularidades} onChange={(e) => setIncluirTitularidades(e.target.checked)} />
                <span>Titularidades (%)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={incluirContratosVigentes} onChange={(e) => setIncluirContratosVigentes(e.target.checked)} />
                <span>Contratos vigentes y cotitulares</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={incluirHipotecas} onChange={(e) => setIncluirHipotecas(e.target.checked)} />
                <span>Hipotecas</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={incluirHistoricos} onChange={(e) => setIncluirHistoricos(e.target.checked)} />
                <span>Histórico de inquilinos (omite fechas invertidas)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={usarFechaRegistroComoCompra} onChange={(e) => setUsarFechaRegistroComoCompra(e.target.checked)} />
                <span>Usar registrationDate como fecha de compra</span>
              </label>
            </div>
          </div>

          {/* Vista previa por vivienda */}
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {analisis.planes.map((plan) => {
              const checked = Boolean(seleccion[plan.origenId]);
              const tieneCritico = plan.avisos.some((a) => a.severidad === 'critico');
              return (
                <div
                  key={plan.origenId}
                  className={`p-3 rounded-xl border transition-colors ${
                    tieneCritico
                      ? 'border-amber-300 bg-amber-50/40'
                      : checked
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-200 bg-slate-50 opacity-60'
                  }`}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSeleccion((prev) => ({ ...prev, [plan.origenId]: e.target.checked }))
                      }
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          {plan.direccion}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-700">
                          {plan.rentaMensual > 0 ? `${plan.rentaMensual} €/mes` : 'Sin alquiler'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        <span>Catastro: <strong className="font-mono">{plan.referenciaCatastral || '—'}</strong></span>
                        <span>Compra: <strong>{plan.valorAdquisicion !== undefined ? `${plan.valorAdquisicion.toLocaleString('es-ES')} €` : '—'}</strong></span>
                        {plan.gastosCompra !== undefined && (
                          <span>Gastos compra: <strong>{plan.gastosCompra.toLocaleString('es-ES')} €</strong></span>
                        )}
                        {plan.porcentajeSuelo !== undefined && (
                          <span>Suelo: <strong>{plan.porcentajeSuelo} %</strong></span>
                        )}
                        {plan.valoracionEstimada !== undefined && (
                          <span>Valor actual: <strong>{plan.valoracionEstimada.toLocaleString('es-ES')} €</strong></span>
                        )}
                        <span>
                          Titularidad:{' '}
                          <strong>
                            {plan.titularidades.map((t) => `${t.claveOrigen} ${t.porcentaje}%`).join(' · ')}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-0.5 text-[10px]">
                        {plan.contratoVigente && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold inline-flex items-center gap-1">
                            <ScrollText className="w-3 h-3" />
                            Inquilino{plan.contratoVigente.cotitular ? 's (2)' : ''}
                            {plan.contratoVigente.fechaInicio ? ` · desde ${plan.contratoVigente.fechaInicio}` : ''}
                          </span>
                        )}
                        {plan.prestamo && (
                          <span className="px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-800 font-semibold inline-flex items-center gap-1">
                            <Landmark className="w-3 h-3" />
                            Hipoteca {plan.prestamo.saldoPendienteActual.toLocaleString('es-ES')} € · {plan.prestamo.tasaInteresAnual}%
                          </span>
                        )}
                      </div>

                      {plan.avisos.length > 0 && (
                        <ul className="pt-1 space-y-0.5">
                          {plan.avisos.map((av, idx) => (
                            <li
                              key={`${plan.origenId}-${av.codigo}-${idx}`}
                              className={`text-[10px] leading-snug ${
                                av.severidad === 'critico' ? 'text-amber-800 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              • {av.mensaje}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </label>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <span className="text-[11px] text-slate-500">
              {seleccionados.length} inmueble(s) seleccionados. No se importan totales anuales de gastos para evitar duplicados con el archivo de movimientos.
            </span>
            <button
              type="button"
              disabled={!mapeoValido || importando}
              onClick={() => void ejecutarImportacion()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{importando ? 'Importando...' : `Importar ${seleccionados.length} inmueble(s)`}</span>
            </button>
          </div>
        </div>
      )}

      {resumen && (
        <div className={`p-3.5 rounded-xl border text-xs space-y-2 ${
          resumen.errores.length === 0
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="font-bold">
              Importación finalizada: {resumen.inmuebles} inmueble(s), {resumen.titularidades} titularidad(es),{' '}
              {resumen.contratosVigentes} contrato(s) vigente(s), {resumen.contratosHistoricos} histórico(s) y{' '}
              {resumen.hipotecas} hipoteca(s).
            </p>
            <button
              type="button"
              onClick={() => setPasoActivo('movimientos')}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
            >
              <span>Continuar al Paso 2</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {resumen.errores.length > 0 && (
            <ul className="list-disc list-inside text-[11px] pt-1">
              {resumen.errores.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
        </div>
      )}

      {pasoActivo === 'movimientos' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-[11px] text-slate-600">
              Sube tu archivo <strong className="font-mono text-slate-700">gastos_e_ingresos_*.json</strong>.
              Los gastos se guardan en <strong>Gastos</strong> (IBI, basuras, comunidad y seguros separados) y
              los ingresos de alquiler en el <strong>registro de cobros</strong> del contrato vigente de cada vivienda.
            </p>
            <button
              type="button"
              onClick={() => inputMovRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{nombreArchivoMov ? 'Cambiar JSON' : 'Subir JSON de movimientos'}</span>
            </button>
            <input
              ref={inputMovRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void manejarArchivoMov(f);
                e.target.value = '';
              }}
            />
          </div>

          {nombreArchivoMov && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Archivo cargado: <strong className="text-slate-700">{nombreArchivoMov}</strong>
              </span>
              {textoJsonMov && (
                <button
                  type="button"
                  onClick={() => aplicarAnalisisMovimientos(textoJsonMov)}
                  className="text-indigo-700 hover:underline font-semibold cursor-pointer"
                >
                  Volver a cruzar con inmuebles/contratos
                </button>
              )}
            </div>
          )}

          {analisisMov && !analisisMov.ok && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{analisisMov.error}</span>
            </div>
          )}

          {analisisMov && analisisMov.ok && (
            <div className="space-y-4">
              {/* KPIs movimientos */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-lg font-extrabold text-slate-900">{analisisMov.totales.total}</div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Movimientos</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-lg font-extrabold text-rose-700">{analisisMov.totales.gastos}</div>
                  <div className="text-[10px] font-semibold text-rose-700 uppercase">
                    Gastos · {analisisMov.totales.importeGastos.toLocaleString('es-ES')} €
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-lg font-extrabold text-emerald-700">{analisisMov.totales.ingresos}</div>
                  <div className="text-[10px] font-semibold text-emerald-700 uppercase">
                    Ingresos · {analisisMov.totales.importeIngresos.toLocaleString('es-ES')} €
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-lg font-extrabold text-amber-700">
                    {analisisMov.totales.futuros}
                  </div>
                  <div className="text-[10px] font-semibold text-amber-700 uppercase">Futuros (pend.)</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
                  <div className="text-lg font-extrabold text-slate-800">
                    {analisisMov.totales.conAdjunto}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Con adjunto</div>
                </div>
              </div>

              {(analisisMov.totales.sinInmueble > 0 || analisisMov.totales.sinContrato > 0) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    {analisisMov.totales.sinInmueble > 0 && (
                      <>
                        <strong>{analisisMov.totales.sinInmueble}</strong> movimiento(s) no encontraron su vivienda.{' '}
                      </>
                    )}
                    {analisisMov.totales.sinContrato > 0 && (
                      <>
                        <strong>{analisisMov.totales.sinContrato}</strong> ingreso(s) no encontraron contrato vigente.{' '}
                      </>
                    )}
                    Asegúrate de haber completado antes el <strong>Paso 1 (Inmuebles)</strong> con sus contratos vigentes y pulsa «Volver a cruzar».
                  </span>
                </div>
              )}

              {/* Filtros rápidos */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {([
                    ['todos', `Todos (${analisisMov.totales.total})`],
                    ['gasto', `Gastos (${analisisMov.totales.gastos})`],
                    ['ingreso', `Ingresos (${analisisMov.totales.ingresos})`],
                    ['avisos', `Con avisos (${analisisMov.movimientos.filter((m) => m.avisos.length > 0).length})`],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFiltroMov(key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        filtroMov === key
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      movimientosSeleccionables.forEach((m) => { next[m.idSugerido] = true; });
                      setSeleccionMov(next);
                    }}
                    className="text-indigo-700 hover:underline font-semibold cursor-pointer"
                  >
                    Marcar listos
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeleccionMov({})}
                    className="text-slate-500 hover:underline font-semibold cursor-pointer"
                  >
                    Desmarcar todos
                  </button>
                </div>
              </div>

              {/* Lista de movimientos */}
              <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
                {movimientosVisibles.map((mov) => {
                  const listo =
                    mov.tipo === 'gasto'
                      ? Boolean(mov.inmuebleIdDestino)
                      : Boolean(mov.inmuebleIdDestino && mov.contratoIdDestino);
                  const checked = Boolean(seleccionMov[mov.idSugerido]) && listo;
                  const tieneCritico = mov.avisos.some((a) => a.severidad === 'critico');

                  return (
                    <div
                      key={mov.idSugerido}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        tieneCritico
                          ? 'border-amber-300 bg-amber-50/40'
                          : checked
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200 bg-slate-50 opacity-65'
                      }`}
                    >
                      <label className={`flex items-start gap-2.5 ${listo ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                        <input
                          type="checkbox"
                          disabled={!listo}
                          checked={checked}
                          onChange={(e) =>
                            setSeleccionMov((prev) => ({
                              ...prev,
                              [mov.idSugerido]: e.target.checked,
                            }))
                          }
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                              {mov.tipo === 'ingreso' ? (
                                <TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <TrendingDown className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              )}
                              <span className="truncate">{mov.concepto}</span>
                            </span>
                            <span
                              className={`text-xs font-extrabold tabular-nums ${
                                mov.tipo === 'ingreso' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {mov.tipo === 'ingreso' ? '+' : '−'}
                              {mov.importe.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-600">
                            <span className="font-semibold text-slate-700">
                              {mov.inmuebleDireccion || `Sin vivienda (${mov.propertyIdOrigen || '—'})`}
                            </span>
                            <span>{mov.fecha}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                mov.tipo === 'ingreso'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {mov.tipo === 'ingreso'
                                ? 'Alquiler (cobro)'
                                : labelCategoriaGasto(mov.categoriaDestino)}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                mov.esFechaFutura
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-blue-50 text-blue-800 border border-blue-200'
                              }`}
                            >
                              {mov.esFechaFutura ? 'PENDIENTE' : 'PAGADO'}
                            </span>
                            {mov.adjuntoNombre && (
                              <span className="inline-flex items-center gap-0.5 text-slate-500">
                                <Paperclip className="w-3 h-3" />
                                Adjunto anotado
                              </span>
                            )}
                          </div>

                          {mov.avisos.length > 0 && (
                            <ul className="space-y-0.5">
                              {mov.avisos.map((av, idx) => (
                                <li
                                  key={`${mov.idSugerido}-${av.codigo}-${idx}`}
                                  className={`text-[10px] leading-snug ${
                                    av.severidad === 'critico' ? 'text-amber-800 font-semibold' : 'text-slate-500'
                                  }`}
                                >
                                  • {av.mensaje}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <span className="text-[11px] text-slate-500">
                  {movimientosSeleccionados.length} de {analisisMov.totales.total} movimiento(s) seleccionados.
                  Si vuelves a importar este mismo archivo, no se duplicarán.
                </span>
                <button
                  type="button"
                  disabled={movimientosSeleccionados.length === 0 || importandoMov}
                  onClick={() => void ejecutarImportacionMovimientos()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {importandoMov
                      ? 'Importando...'
                      : `Importar ${movimientosSeleccionados.length} movimiento(s)`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {resumenMov && (
            <div className={`p-3.5 rounded-xl border text-xs space-y-1 ${
              resumenMov.errores.length === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <p className="font-bold">
                Movimientos importados: {resumenMov.gastos} gasto(s) y {resumenMov.ingresos} ingreso(s) de alquiler
                en {resumenMov.contratosActualizados} contrato(s).
              </p>
              {resumenMov.errores.length > 0 && (
                <ul className="list-disc list-inside text-[11px] pt-1">
                  {resumenMov.errores.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
