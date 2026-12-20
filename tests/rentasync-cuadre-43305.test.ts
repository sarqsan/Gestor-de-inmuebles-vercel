import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  analizarJsonInmueblesRentasync,
  analizarMovimientosRentasync,
  aplicarMovimientosIngresoAContratosRentasync,
  construirCobroDesdeMovimientoRentasync,
  construirContratoDesdePlanRentasync,
  construirGastoDesdeMovimientoRentasync,
  construirInmuebleDesdePlanRentasync,
  normalizarCuotasHistoricasAbonadas,
  reconciliarCobrosAnualizadosImportados,
  repararContratosRentasyncSinApunteAnual,
  type MapeoPropietariosRentasync,
} from '../src/lib/importExport/migracionRentasync';
import {
  calcularCarteraPortfolioAnio,
  calcularDesgloseTitularesPortfolio,
} from '../src/components/sections/OwnerPortfolioDashboard';
import { calcularResumenCobros, generarPeriodosParaContrato, obtenerTodosCobros } from '../src/utils/cobrosEngine';
import { resumenGastos } from '../src/utils/gastosEngine';
import { cuadreRentabilidad, resumenGlobal } from '../src/utils/rentabilidadEngine';
import type { CobroPeriodo, ContratoFormalizacion, Gasto, Inmueble, Propietario, Titularidad } from '../src/types';

const FECHA_REF = '2026-12-17';

const propSantiago: Propietario = {
  id: 'prop_santiago',
  nombre: 'Santiago',
  nifCif: '00000001A',
  tipoPropietario: 'persona_fisica',
  telefono: '',
  email: '',
  direccion: '',
  ciudad: '',
  codigoPostal: '',
  cuentasBancarias: [],
  fechaCreacion: '2026-01-01T00:00:00Z',
  fechaActualizacion: '2026-01-01T00:00:00Z',
};

const propYolanda: Propietario = {
  id: 'prop_yolanda',
  nombre: 'Yolanda',
  nifCif: '74681462W',
  tipoPropietario: 'persona_fisica',
  telefono: '',
  email: '',
  direccion: '',
  ciudad: '',
  codigoPostal: '',
  cuentasBancarias: [],
  fechaCreacion: '2026-01-01T00:00:00Z',
  fechaActualizacion: '2026-01-01T00:00:00Z',
};

function cargarFixturesReales() {
  const inmPath = path.resolve(
    __dirname,
    '../public/assets/aistudio/inmuebles_rentasync_2026-12-14_1bfe68a0.json'
  );
  const movPath = path.resolve(
    __dirname,
    '../public/assets/aistudio/gastos_e_ingresos_Todos_Inmuebles_Todas_Anualidades_2026-12-14_57493df0.json'
  );
  const textoInm = fs.readFileSync(inmPath, 'utf-8');
  const textoMov = fs.readFileSync(movPath, 'utf-8');

  const mapeo: MapeoPropietariosRentasync = {
    user1: propSantiago.id,
    user2: propYolanda.id,
  };
  const propietariosPorId: Record<string, Propietario> = {
    [propSantiago.id]: propSantiago,
    [propYolanda.id]: propYolanda,
  };

  const anInm = analizarJsonInmueblesRentasync(textoInm, []);
  expect(anInm.ok).toBe(true);

  const inmuebles: Inmueble[] = [];
  const contratos: ContratoFormalizacion[] = [];

  for (const plan of anInm.planes) {
    const inm = construirInmuebleDesdePlanRentasync(plan, mapeo, {
      guardarFechaRegistroComoCompra: false,
      fechaHoyISO: FECHA_REF,
      propietarioCuentaId: propYolanda.id,
      propietariosPorId,
    });
    inmuebles.push(inm);

    const propPrincipal = propietariosPorId[mapeo[plan.ownerPrincipalKey] || propYolanda.id];
    if (plan.contratoVigente) {
      contratos.push(
        construirContratoDesdePlanRentasync(plan, plan.contratoVigente, inm, propPrincipal, FECHA_REF)
      );
    }
    for (const hist of plan.contratosHistoricos) {
      if (hist.fechasInvertidas) continue;
      contratos.push(construirContratoDesdePlanRentasync(plan, hist, inm, propPrincipal, FECHA_REF));
    }
  }

  const anMov = analizarMovimientosRentasync(textoMov, inmuebles, contratos, FECHA_REF, []);
  expect(anMov.ok).toBe(true);

  return { anInm, anMov, inmuebles, contratos, textoMov };
}

describe('Migración RentaSync · Cuadre exacto 43.305 € (sin duplicar mensualidades + anuales)', () => {
  it('importación completa (Paso 1 + Paso 2) cuadra exactamente en 43.305 € brutos, 7.488,73 € gastos y 35.816,27 € netos en 2026', () => {
    const { anInm, anMov, inmuebles, contratos } = cargarFixturesReales();
    const inmueblesPorId = new Map(inmuebles.map((i) => [i.id, i]));
    const planPorInmuebleId = new Map(anInm.planes.map((p) => [p.idSugerido, p]));

    const gastos: Gasto[] = [];
    for (const mov of anMov.movimientos) {
      if (mov.tipo !== 'gasto') continue;
      const inm = mov.inmuebleIdDestino ? inmueblesPorId.get(mov.inmuebleIdDestino) : undefined;
      if (!inm) continue;
      const g = construirGastoDesdeMovimientoRentasync(mov, inm);
      if (g) gastos.push(g);
    }

    const movsIngreso = anMov.movimientos.filter((m) => m.tipo === 'ingreso');
    const resIngresos = aplicarMovimientosIngresoAContratosRentasync({
      contratos,
      movimientosIngreso: movsIngreso,
      inmueblesPorId,
      fechaHoyISO: FECHA_REF,
    });

    expect(resIngresos.ingresosAplicados).toBe(7);

    const cobrosTodos = obtenerTodosCobros(resIngresos.contratosActualizados);
    const cobros2026 = cobrosTodos.filter((c) => c.anio === 2026);
    const resumen2026 = calcularResumenCobros(cobros2026);

    expect(resumen2026.totalRecibido).toBe(43305);
    expect(resumen2026.totalPrevisto).toBe(43305);
    expect(resumen2026.porcentajeCobrado).toBe(100);

    const gastos2026 = gastos.filter(
      (g) => g.ejercicioFiscal === 2026 || (g.fechaDevengo || '').startsWith('2026-')
    );
    const resGas2026 = resumenGastos(gastos2026);
    expect(Math.round(resGas2026.salidaCajaPagada * 100) / 100).toBe(7488.73);
    expect(Math.round((resumen2026.totalRecibido - resGas2026.salidaCajaPagada) * 100) / 100).toBe(35816.27);

    // Reparto por titularidad (Yolanda = user2 -> 27.285 € bruto / 23.063,58 € neto; Santiago = user1 -> 16.020 € bruto)
    let brutoYolanda = 0;
    let gastosYolanda = 0;
    let brutoSantiago = 0;
    for (const inm of inmuebles) {
      const plan = planPorInmuebleId.get(inm.id)!;
      const pctYolanda = (plan.titularidades.find((t) => t.claveOrigen === 'user2')?.porcentaje ?? 0) / 100;
      const pctSantiago = (plan.titularidades.find((t) => t.claveOrigen === 'user1')?.porcentaje ?? 0) / 100;
      const ingInm = cobros2026
        .filter((c) => c.inmuebleId === inm.id && c.estado !== 'ANULADO')
        .reduce((s, c) => s + (c.importeRecibido || 0), 0);
      const gasInm = gastos2026
        .filter((g) => g.inmuebleId === inm.id && g.estado === 'PAGADO')
        .reduce((s, g) => s + (g.importe || 0), 0);
      brutoYolanda += ingInm * pctYolanda;
      gastosYolanda += gasInm * pctYolanda;
      brutoSantiago += ingInm * pctSantiago;
    }
    expect(Math.round(brutoYolanda * 100) / 100).toBe(27285);
    expect(Math.round((brutoYolanda - gastosYolanda) * 100) / 100).toBe(23063.58);
    expect(Math.round(brutoSantiago * 100) / 100).toBe(16020);

    // Cuadre de rentabilidad 2026 también coincide exacto y no cuenta cuotas anuladas
    const cuadre2026 = cuadreRentabilidad({ cobros: cobrosTodos, gastos, inmuebles }, 2026);
    const global2026 = resumenGlobal(cuadre2026);
    expect(global2026.ingresosCobrado).toBe(43305);
    expect(global2026.gastosExplotacion).toBe(7488.73);
    expect(global2026.resultadoOperativo).toBe(35816.27);
    const totalNumCobros2026 = cuadre2026.reduce((s, f) => s + f.numCobros, 0);
    expect(totalNumCobros2026).toBe(7);

    // La generación de periodos posterior (sincronización de App) NO regenera cuotas anuladas de 2026
    for (const ctr of resIngresos.contratosActualizados) {
      const conPeriodos = generarPeriodosParaContrato(ctr);
      const cobrado2026Ctr = conPeriodos
        .filter((c) => c.anio === 2026 && c.estado !== 'ANULADO')
        .reduce((s, c) => s + (c.importeRecibido || 0), 0);
      const esperadoCtr = (ctr.registroCobros ?? [])
        .filter((c) => c.anio === 2026 && c.estado !== 'ANULADO')
        .reduce((s, c) => s + (c.importeRecibido || 0), 0);
      expect(cobrado2026Ctr).toBe(esperadoCtr);
    }
  });

  it('reconciliarCobrosAnualizadosImportados repara contratos ya persistidos con el bug antiguo y respeta cobros manuales', () => {
    const { anMov, inmuebles, contratos } = cargarFixturesReales();
    const inmueblesPorId = new Map(inmuebles.map((i) => [i.id, i]));

    // Simular exactamente el estado defectuoso que existía antes del arreglo en Firestore:
    // solo se reemplazaba 2026-07 y se dejaban las otras 11 mensualidades de 2026 como PAGADO.
    const contratosLegacyBug = contratos.map((ctr) => {
      const norm = normalizarCuotasHistoricasAbonadas(ctr, FECHA_REF).contrato;
      const existentes: CobroPeriodo[] = [...(norm.registroCobros || [])];
      const movsCtr = anMov.movimientos.filter((m) => m.tipo === 'ingreso' && m.contratoIdDestino === ctr.id);
      for (const mov of movsCtr) {
        const inm = inmueblesPorId.get(mov.inmuebleIdDestino!)!;
        const cobro = construirCobroDesdeMovimientoRentasync(mov, inm, norm)!;
        const clave = `${cobro.anio}-${String(cobro.mes).padStart(2, '0')}`;
        const idx = existentes.findIndex((x) => x.id === cobro.id || `${x.anio}-${String(x.mes).padStart(2, '0')}` === clave);
        if (idx >= 0) existentes[idx] = cobro;
        else existentes.push(cobro);
      }
      return { ...norm, registroCobros: existentes };
    });

    // Añadir un cobro manual con justificante para comprobar que NO se anula ni se toca
    const contratoManualTest = contratosLegacyBug.find((c) =>
      (c.registroCobros ?? []).some((cb) => cb.anio === 2025)
    )!;
    const cobroManual2026: CobroPeriodo = {
      id: 'cobro_manual_protegido',
      inmuebleId: contratoManualTest.inmuebleId,
      contratoId: contratoManualTest.id,
      inquilinoId: contratoManualTest.candidatoId,
      propietarioId: contratoManualTest.propietarioId,
      mes: 1,
      anio: 2026,
      periodoMesAnio: '2026-01',
      nombreMes: 'Enero 2026',
      importePrevisto: 500,
      importeRecibido: 500,
      fechaVencimiento: '2026-01-05',
      fechaPago: '2026-01-05',
      estado: 'PAGADO',
      justificante: {
        id: 'just_manual_1',
        nombreArchivo: 'recibo_manual.pdf',
        tipoMime: 'application/pdf',
        tamanoBytes: 1024,
        fechaSubida: '2026-01-05T00:00:00Z',
        subidoPor: 'Yolanda',
      },
      historialCambios: [],
    };
    // Primero verificamos el caso puro sin extras manuales -> 43.305 € exactos
    const brutosBug = calcularResumenCobros(
      obtenerTodosCobros(contratosLegacyBug).filter((c) => c.anio === 2026)
    ).totalRecibido;
    expect(brutosBug).toBeGreaterThan(60000);

    const reparado = reconciliarCobrosAnualizadosImportados(contratosLegacyBug);
    expect(reparado.cuotasAnuladas).toBeGreaterThan(0);

    const cobros2026Reparados = obtenerTodosCobros(reparado.contratosActualizados).filter((c) => c.anio === 2026);
    const resumenReparado = calcularResumenCobros(cobros2026Reparados);
    expect(resumenReparado.totalRecibido).toBe(43305);
    expect(resumenReparado.totalPrevisto).toBe(43305);

    // Segunda ejecución idempotente: 0 cambios
    const segunda = reconciliarCobrosAnualizadosImportados(reparado.contratosActualizados);
    expect(segunda.contratosModificados.length).toBe(0);
    expect(segunda.cuotasAnuladas).toBe(0);

    // Con cobro manual (con justificante) sí lo respeta
    const conManual = contratosLegacyBug.map((c) =>
      c.id === contratoManualTest.id
        ? {
            ...c,
            registroCobros: (c.registroCobros ?? []).map((cb) =>
              cb.anio === 2026 && cb.mes === 1 ? cobroManual2026 : cb
            ),
          }
        : c
    );
    const reparadoConManual = reconciliarCobrosAnualizadosImportados(conManual);
    const cobroManualResultado = reparadoConManual.contratosActualizados
      .find((c) => c.id === contratoManualTest.id)!
      .registroCobros!.find((cb) => cb.anio === 2026 && cb.mes === 1)!;
    expect(cobroManualResultado.estado).toBe('PAGADO');
    expect(cobroManualResultado.justificante?.nombreArchivo).toBe('recibo_manual.pdf');
  });

  it('OwnerPortfolioDashboard calcula 43.305 € ingresos, 7.488,73 € gastos op., excluye BAJA sin movimientos y fusiona arrendadores duplicados por NIF/nombre', () => {
    const { anInm, anMov, inmuebles, contratos } = cargarFixturesReales();
    const inmueblesPorId = new Map(inmuebles.map((i) => [i.id, i]));
    const planPorInmuebleId = new Map(anInm.planes.map((p) => [p.idSugerido, p]));

    const gastos: Gasto[] = [];
    for (const mov of anMov.movimientos) {
      if (mov.tipo !== 'gasto') continue;
      const inm = mov.inmuebleIdDestino ? inmueblesPorId.get(mov.inmuebleIdDestino) : undefined;
      if (!inm) continue;
      const g = construirGastoDesdeMovimientoRentasync(mov, inm);
      if (g) gastos.push(g);
    }

    const resIngresos = aplicarMovimientosIngresoAContratosRentasync({
      contratos,
      movimientosIngreso: anMov.movimientos.filter((m) => m.tipo === 'ingreso'),
      inmueblesPorId,
      fechaHoyISO: FECHA_REF,
    });
    const cobros = obtenerTodosCobros(resIngresos.contratosActualizados);

    // Simular exactamente el escenario de las capturas:
    // - Inmuebles adicionales en estado BAJA (con 0 €) que antes causaban ARRENDADOR 3 y ARRENDADOR 4
    // - Variantes de nombre/casing/IDs duplicados compartiendo NIF 74681462W y 76145922Y
    const yolandaCanonical: Propietario = {
      ...propYolanda,
      id: 'prop_yolanda_canon',
      nombre: 'YOLANDA IBAÑEZ JIMENEZ',
      nifCif: '74681462W',
    };
    const santiagoCanonical: Propietario = {
      ...propSantiago,
      id: 'prop_santiago_canon',
      nombre: 'SANTIAGO IGNACIO ARQUERO SANTOS',
      nifCif: '76145922Y',
    };
    const santiagoVariante: Propietario = {
      ...propSantiago,
      id: 'prop_santiago_dup',
      nombre: 'Santiago Ignacio arquero santos',
      nifCif: '76145922Y',
    };

    const titularesConDuplicados: Propietario[] = [
      propYolanda,
      yolandaCanonical,
      propSantiago,
      santiagoCanonical,
      santiagoVariante,
    ];

    const titularidades: Titularidad[] = [];
    for (const inm of inmuebles) {
      const plan = planPorInmuebleId.get(inm.id)!;
      for (const t of plan.titularidades) {
        const esYol = t.claveOrigen === 'user2';
        titularidades.push({
          id: `tit_${inm.id}_${t.claveOrigen}`,
          inmuebleId: inm.id,
          propietarioId: esYol ? yolandaCanonical.id : santiagoVariante.id,
          propietarioNombre: esYol ? 'yolanda ibañez jimenez' : 'Santiago Ignacio arquero santos',
          porcentajeTitularidad: t.porcentaje,
          fechaInicio: '2020-01-01',
          estado: 'VIGENTE',
          createdAt: FECHA_REF,
          updatedAt: FECHA_REF,
        });
      }
    }

    const inmueblesBajaDuplicados: Inmueble[] = [
      {
        ...inmuebles[0],
        id: 'prop_baja_1',
        estadoPatrimonial: 'BAJA',
        estadoExplotacion: 'SIN_EXPLOTACION',
        estado: 'disponible',
        datosFiscales: {
          ...inmuebles[0].datosFiscales,
          propietarioPrincipal: {
            nombre: 'YOLANDA IBÁÑEZ JIMÉNEZ',
            nifDni: '74681462W',
            direccion: '',
            propietarioId: 'otra_clave_yolanda',
          },
        },
      },
      {
        ...inmuebles[1],
        id: 'prop_baja_2',
        estadoPatrimonial: 'VENDIDO',
        estadoExplotacion: 'SIN_EXPLOTACION',
        estado: 'disponible',
        datosFiscales: {
          ...inmuebles[1].datosFiscales,
          propietarioPrincipal: {
            nombre: 'Santiago Ignacio Arquero Santos',
            nifDni: '76145922Y',
            direccion: '',
            propietarioId: 'otra_clave_santiago',
          },
        },
      },
    ];

    const cartera = calcularCarteraPortfolioAnio({
      anio: 2026,
      inmuebles: [...inmuebles, ...inmueblesBajaDuplicados],
      contratos: resIngresos.contratosActualizados,
      cobros,
      gastos,
      prestamos: [],
    });

    expect(cartera.filas).toHaveLength(7);
    expect(cartera.ingresosTotales).toBe(43305);
    expect(cartera.gastosOperativosTotales).toBe(7488.73);
    expect(cartera.noiTotal).toBe(35816.27);

    const desglose = calcularDesgloseTitularesPortfolio({
      filas: cartera.filas,
      titulares: titularesConDuplicados,
      titularidades,
    });

    expect(desglose).toHaveLength(2);

    const resYolanda = desglose.find((d) => d.nif === '74681462W')!;
    const resSantiago = desglose.find((d) => d.nif === '76145922Y')!;

    expect(resYolanda).toBeDefined();
    expect(resYolanda.numInmuebles).toBe(6);
    expect(resYolanda.brutoAnual).toBe(27285);
    expect(resYolanda.gastosOperativos).toBeCloseTo(4221.42, 1);
    expect(resYolanda.netoFiscal).toBeCloseTo(23063.58, 1);

    expect(resSantiago).toBeDefined();
    expect(resSantiago.numInmuebles).toBe(5);
    expect(resSantiago.brutoAnual).toBe(16020);
    expect(resSantiago.gastosOperativos).toBeCloseTo(3267.31, 1);
    expect(resSantiago.netoFiscal).toBeCloseTo(12752.69, 1);
  });

  it('repararContratosRentasyncSinApunteAnual recupera automáticamente CL ESPAÑOLA VICAR (6.000 €) desde el estado 37.805 € hasta 43.305 € y respeta ediciones manuales', () => {
    const { anMov, inmuebles, contratos, textoMov } = cargarFixturesReales();
    const inmueblesPorId = new Map(inmuebles.map((i) => [i.id, i]));

    // Aplicar todos los ingresos EXCEPTO CL ESPAÑOLA VICAR (inm_rs_prop_1783441481122_2), dejando allí solo 2026-12 (500 € auto-generado)
    const movsSinVicar = anMov.movimientos.filter(
      (m) => m.tipo === 'ingreso' && m.inmuebleIdDestino !== 'inm_rs_prop_1783441481122_2'
    );
    const parcial = aplicarMovimientosIngresoAContratosRentasync({
      contratos,
      movimientosIngreso: movsSinVicar,
      inmueblesPorId,
      fechaHoyISO: FECHA_REF,
    });

    const ctrVicarId = 'ctr_rs_prop_1783441481122_2_vigente';
    const contratosConEstado37805 = parcial.contratosActualizados;

    const totalAntes = calcularResumenCobros(
      obtenerTodosCobros(contratosConEstado37805).filter((c) => c.anio === 2026)
    ).totalRecibido;
    expect(totalAntes).toBe(37805);

    const recuperado = repararContratosRentasyncSinApunteAnual({
      contratos: contratosConEstado37805,
      inmuebles,
      textoJsonMovimientos: textoMov,
      fechaHoyISO: FECHA_REF,
    });

    expect(recuperado.ingresosRecuperados).toBe(1);
    expect(recuperado.contratosModificados.map((c) => c.id)).toContain(ctrVicarId);

    const totalDespues = calcularResumenCobros(
      obtenerTodosCobros(recuperado.contratosActualizados).filter((c) => c.anio === 2026)
    ).totalRecibido;
    expect(totalDespues).toBe(43305);

    // Idempotente en segunda ejecución
    const segunda = repararContratosRentasyncSinApunteAnual({
      contratos: recuperado.contratosActualizados,
      inmuebles,
      textoJsonMovimientos: textoMov,
      fechaHoyISO: FECHA_REF,
    });
    expect(segunda.ingresosRecuperados).toBe(0);
    expect(segunda.contratosModificados).toHaveLength(0);

    // Si el propietario editó manualmente CL ESPAÑOLA VICAR (tiene justificante), NO la sobreescribe
    const conJustificanteManual = contratosConEstado37805.map((c) =>
      c.id === ctrVicarId
        ? {
            ...c,
            registroCobros: (c.registroCobros ?? []).map((cb) => ({
              ...cb,
              justificante: {
                id: 'just_vicar_1',
                nombreArchivo: 'bizum_dic.jpg',
                tipoMime: 'image/jpeg',
                tamanoBytes: 512,
                fechaSubida: FECHA_REF,
                subidoPor: 'Yolanda',
              },
            })),
          }
        : c
    );
    const protegido = repararContratosRentasyncSinApunteAnual({
      contratos: conJustificanteManual,
      inmuebles,
      textoJsonMovimientos: textoMov,
      fechaHoyISO: FECHA_REF,
    });
    expect(protegido.ingresosRecuperados).toBe(0);
    expect(protegido.contratosModificados).toHaveLength(0);
  });
});
