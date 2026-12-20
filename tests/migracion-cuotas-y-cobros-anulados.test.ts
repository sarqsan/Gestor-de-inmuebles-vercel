import { describe, expect, it } from 'vitest';
import {
  construirContratoDesdePlanRentasync,
  normalizarCuotasHistoricasAbonadas,
  type ContratoPropuestoRentasync,
  type InmuebleRentasyncPlan,
} from '../src/lib/importExport/migracionRentasync';
import {
  calcularResumenCobros,
  generarResumenFiscalInmueble,
} from '../src/utils/cobrosEngine';
import {
  calcularDiasUnicosAlquiladosEjercicio,
  calcularGuiaModelo100,
  generarResumenFiscalAnual,
} from '../src/utils/fiscalEngine';
import type { CobroPeriodo, ContratoFormalizacion, Gasto, Inmueble } from '../src/types';

const inmuebleBase: Inmueble = {
  id: 'inm_test_1',
  direccion: 'Calle Alcalá 100, 3ºB',
  ciudad: 'Madrid',
  precio: 900,
  estado: 'alquilado',
  habitaciones: 2,
  banos: 1,
  superficie: 75,
  candidatosCount: 0,
  fianzaMeses: 1,
  referenciaCatastral: '1234567VK4713S0001WX',
  propietarioId: 'prop_1',
  datosCatastrales: {
    referenciaCatastral: '1234567VK4713S0001WX',
    valorCatastral: 140000,
    valorConstruccion: 90000,
  },
};

const planBase: InmuebleRentasyncPlan = {
  origenId: 'rs_1',
  idSugerido: 'inm_test_1',
  direccion: inmuebleBase.direccion,
  ciudad: 'Madrid',
  rentaMensual: 900,
  valoracionesAnuales: [],
  ownerPrincipalKey: 'user1',
  titularidades: [{ claveOrigen: 'user1', porcentaje: 100 }],
  contratosHistoricos: [],
  resumenGastos: { ibi: 0, comunidad: 0, seguro: 0, reparaciones: 0 },
  avisos: [],
};

describe('Migración RentaSync · Cuotas anteriores abonadas por defecto', () => {
  it('marca como PAGADO todas las cuotas vencidas hasta hoy en contratos vigentes importados', () => {
    const propuesta: ContratoPropuestoRentasync = {
      idSugerido: 'con_vigente_1',
      esVigente: true,
      titular: { nombre: 'María López', dni: '12345678A' },
      rentaMensual: 900,
      fechaInicio: '2026-01-01',
    };

    const contrato = construirContratoDesdePlanRentasync(
      planBase,
      propuesta,
      inmuebleBase,
      undefined,
      '2026-04-20'
    );

    const cobros = contrato.registroCobros || [];
    expect(cobros.map((c) => c.periodoMesAnio)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
    ]);
    for (const c of cobros) {
      expect(c.estado).toBe('PAGADO');
      expect(c.importeRecibido).toBe(900);
      expect(c.fechaPago).toBe(c.fechaVencimiento);
    }
  });

  it('normalizarCuotasHistoricasAbonadas regulariza RETRASADO/PENDIENTE automáticos respetando INCIDENCIA y ANULADO', () => {
    const contratoMock = {
      id: 'con_norm',
      inmuebleId: 'inm_test_1',
      candidatoId: 'inq_1',
      candidatoNombre: 'Carlos',
      candidatoDni: '99999999Z',
      rentaMensual: 800,
      fechaInicioContrato: '2026-01-01',
      esVigente: true,
      diaLimitePagoMes: 5,
      registroCobros: [
        {
          id: 'c1',
          periodoMesAnio: '2026-01',
          nombreMes: 'Enero 2026',
          fechaVencimiento: '2026-01-05',
          estado: 'RETRASADO',
          importePrevisto: 800,
          importeRecibido: 0,
          historialCambios: [],
        },
        {
          id: 'c2',
          periodoMesAnio: '2026-02',
          nombreMes: 'Febrero 2026',
          fechaVencimiento: '2026-02-05',
          estado: 'INCIDENCIA',
          motivoIncidencia: 'Impago reportado manualmente',
          importePrevisto: 800,
          importeRecibido: 0,
          historialCambios: [],
        },
        {
          id: 'c3',
          periodoMesAnio: '2026-03',
          nombreMes: 'Marzo 2026',
          fechaVencimiento: '2026-03-05',
          estado: 'ANULADO',
          importePrevisto: 0,
          importeRecibido: 0,
          historialCambios: [],
        },
      ] as unknown as CobroPeriodo[],
    } as ContratoFormalizacion;

    const { contrato, actualizados } = normalizarCuotasHistoricasAbonadas(
      contratoMock,
      '2026-04-20'
    );

    expect(actualizados).toBe(1);
    expect(contrato.registroCobros?.[0].estado).toBe('PAGADO');
    expect(contrato.registroCobros?.[0].importeRecibido).toBe(800);
    expect(contrato.registroCobros?.[1].estado).toBe('INCIDENCIA');
    expect(contrato.registroCobros?.[2].estado).toBe('ANULADO');
  });
});

describe('cobrosEngine · Exclusión de ANULADO y soporte PAGADO', () => {
  it('excluye cuotas ANULADO del conteo de pendientes y contabiliza PAGADO en resumen y fiscal', () => {
    const cobros: CobroPeriodo[] = [
      {
        id: 'c_ene',
        inmuebleId: 'inm_test_1',
        contratoId: 'con_1',
        inquilinoId: 'inq_1',
        propietarioId: 'prop_1',
        mes: 1,
        anio: 2026,
        periodoMesAnio: '2026-01',
        nombreMes: 'Enero 2026',
        importePrevisto: 900,
        importeRecibido: 900,
        fechaVencimiento: '2026-01-05',
        estado: 'PAGADO',
        historialCambios: [],
      },
      {
        id: 'c_feb_borrado',
        inmuebleId: 'inm_test_1',
        contratoId: 'con_1',
        inquilinoId: 'inq_1',
        propietarioId: 'prop_1',
        mes: 2,
        anio: 2026,
        periodoMesAnio: '2026-02',
        nombreMes: 'Febrero 2026',
        importePrevisto: 0,
        importeRecibido: 0,
        fechaVencimiento: '2026-02-05',
        estado: 'ANULADO',
        historialCambios: [],
      },
    ];

    const resumen = calcularResumenCobros(cobros);
    expect(resumen.totalPeriodos).toBe(1);
    expect(resumen.countPendientes).toBe(0);
    expect(resumen.countCobrados).toBe(1);
    expect(resumen.totalRecibido).toBe(900);

    const contratoStub = {
      id: 'con_1',
      candidatoId: 'inq_1',
      candidatoNombre: 'Ana',
      candidatoDni: '12345678A',
      inmuebleId: 'inm_test_1',
      rentaMensual: 900,
      fechaInicioContrato: '2026-01-01',
      registroCobros: cobros,
    } as ContratoFormalizacion;

    const resumenFiscal = generarResumenFiscalInmueble(
      'inm_test_1',
      2026,
      [inmuebleBase],
      [contratoStub]
    )!;
    expect(resumenFiscal.mesesCobradosCount).toBe(1);
    expect(resumenFiscal.totalAnualCobrado).toBe(900);
    expect(resumenFiscal.totalAnualPendiente).toBe(0);
  });
});

describe('fiscalEngine · Múltiples inquilinos en el año y % titularidad AEAT', () => {
  it('incluye datos completos de varios contratos/inquilinos del mismo ejercicio, evita >365 días y escala por % titularidad', () => {
    const c1: ContratoFormalizacion = {
      id: 'con_hist_2026',
      candidatoId: 'inq_a',
      candidatoNombre: 'Ana Torres',
      candidatoDni: '11111111H',
      candidatoTelefono: '',
      candidatoEmail: '',
      tieneCotitular: true,
      cotitularNombre: 'Pedro Ruiz',
      cotitularDni: '22222222J',
      inmuebleId: 'inm_test_1',
      propietarioId: 'prop_1',
      inmuebleNombre: inmuebleBase.direccion,
      inmuebleDireccion: inmuebleBase.direccion,
      inmuebleCiudad: 'Madrid',
      propietarioNombre: 'Propietario Uno',
      propietarioDni: '00000000T',
      propietarioDireccion: '',
      propietarioTelefono: '',
      propietarioEmail: '',
      propietarioIban: '',
      rentaMensual: 800,
      fianzaLegalMeses: 1,
      fianzaLegalImporte: 800,
      garantiaAdicionalMeses: 0,
      garantiaAdicionalImporte: 0,
      fechaInicioContrato: '2026-01-01',
      fechaFinContrato: '2026-05-31',
      esVigente: false,
      estado: 'FINALIZADO',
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
      evaluacionAsegurabilidad: {
        dictamen: 'APTO_RECOMENDADO',
        scoreSolvencia: 80,
        ratioEsfuerzo: 25,
        ingresosNetosMensuales: 3200,
        rentaMensual: 800,
        ingresosSobrantes: 2400,
        antiguedadSuficiente: true,
        documentosValidadosCount: 0,
        documentosObligatoriosCompletos: true,
        puntosPositivos: [],
        factoresRiesgo: [],
        recomendaciones: [],
        primaEstimadaAnual: 0,
        primaEstimadaMensual: 0,
        coberturasSugeridas: { mesesImpago: 12, defensaJuridicaImporte: 3000, actosVandalicosImporte: 3000 },
      },
      actaEntregaLlaves: {
        fechaEntrega: '2026-01-01',
        juegosLlavesVivienda: 2,
        juegosLlavesPortal: 2,
        juegosLlavesBuzon: 1,
        juegosLlavesGarajeTrastero: 0,
      },
      firmaArrendador: { firmado: true },
      firmaArrendatario: { firmado: true },
      fechaCreacion: '2026-01-01T00:00:00Z',
      fechaActualizacion: '2026-05-31T00:00:00Z',
      historial: [],
      registroCobros: [1, 2, 3, 4, 5].map((mes) => ({
        id: `cob_1_${mes}`,
        inmuebleId: 'inm_test_1',
        contratoId: 'con_hist_2026',
        inquilinoId: 'inq_a',
        propietarioId: 'prop_1',
        mes,
        anio: 2026,
        periodoMesAnio: `2026-${String(mes).padStart(2, '0')}`,
        nombreMes: `Mes ${mes} 2026`,
        importePrevisto: 800,
        importeRecibido: 800,
        fechaVencimiento: `2026-${String(mes).padStart(2, '0')}-05`,
        estado: 'PAGADO',
        historialCambios: [],
      })),
    };

    const c2: ContratoFormalizacion = {
      ...c1,
      id: 'con_vig_2026',
      candidatoId: 'inq_b',
      candidatoNombre: 'Luis Gómez',
      candidatoDni: '33333333P',
      tieneCotitular: false,
      cotitularNombre: undefined,
      cotitularDni: undefined,
      rentaMensual: 950,
      fechaInicioContrato: '2026-06-01',
      fechaFinContrato: undefined,
      esVigente: true,
      estado: 'FORMALIZADO_ACTIVO',
      registroCobros: [6, 7, 8, 9, 10, 11, 12].map((mes) => ({
        id: `cob_2_${mes}`,
        inmuebleId: 'inm_test_1',
        contratoId: 'con_vig_2026',
        inquilinoId: 'inq_b',
        propietarioId: 'prop_1',
        mes,
        anio: 2026,
        periodoMesAnio: `2026-${String(mes).padStart(2, '0')}`,
        nombreMes: `Mes ${mes} 2026`,
        importePrevisto: 950,
        importeRecibido: 950,
        fechaVencimiento: `2026-${String(mes).padStart(2, '0')}-05`,
        estado: 'PAGADO',
        historialCambios: [],
      })),
    };

    const gastos: Gasto[] = [
      {
        id: 'g_ibi',
        inmuebleId: 'inm_test_1',
        propietarioId: 'prop_1',
        tipo: 'EXPLOTACION',
        categoria: 'IBI',
        concepto: 'IBI 2026',
        importe: 400,
        estado: 'PAGADO',
        fechaDevengo: '2026-06-15',
        aCargoDe: 'arrendador',
        deducible: true,
        createdAt: '2026-06-15T00:00:00Z',
        updatedAt: '2026-06-15T00:00:00Z',
      },
    ];

    const resumen = generarResumenFiscalAnual(
      'inm_test_1',
      2026,
      [inmuebleBase],
      [c1, c2],
      gastos
    )!;

    expect(resumen.numContratos).toBe(2);
    expect(resumen.numInquilinos).toBe(2);
    expect(resumen.periodosOcupacion[0]).toMatchObject({
      inquilinoNombre: 'Ana Torres',
      inquilinoDni: '11111111H',
      cotitularNombre: 'Pedro Ruiz',
      cotitularDni: '22222222J',
      ingresosCobradosEjercicio: 4000,
      esVigente: false,
    });
    expect(resumen.periodosOcupacion[1]).toMatchObject({
      inquilinoNombre: 'Luis Gómez',
      inquilinoDni: '33333333P',
      ingresosCobradosEjercicio: 6650,
      esVigente: true,
    });
    expect(calcularDiasUnicosAlquiladosEjercicio([c1, c2], 2026)).toBe(365);

    const guia50 = calcularGuiaModelo100({
      resumen,
      inmueble: inmuebleBase,
      porcentajeReduccion: 50,
      porcentajeTitularidad: 50,
    });

    // Ingresos 100% = 4000 + 6650 = 10650 -> al 50% = 5325
    expect(guia50.ingresos0102).toBe(5325);
    expect(guia50.diasAlquilados).toBe(365);
    // IBI 400 (50% = 200) + Amortización 3% sobre 90000 = 2700 (50% = 1350) -> 1550
    expect(guia50.amortizacion0117).toBe(1350);
    expect(guia50.gastos0122).toBe(1550);
    expect(guia50.rendimientoPrevio0124).toBe(3775);
    expect(guia50.reduccion0128).toBe(1887.5);
    expect(guia50.rendimientoReducido0135).toBe(1887.5);
  });
});
