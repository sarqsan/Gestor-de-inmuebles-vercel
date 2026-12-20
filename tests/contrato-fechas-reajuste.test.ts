import { describe, expect, it } from 'vitest';
import type { CobroPeriodo, ContratoFormalizacion } from '../src/types';
import { generarPeriodosParaContrato } from '../src/utils/cobrosEngine';
import { reajustarFechasYCuotasContrato } from '../src/utils/contratoFechasEngine';

function crearCobro(periodo: string, importe: number, estado: CobroPeriodo['estado'] = 'PAGADO'): CobroPeriodo {
  const [anio, mes] = periodo.split('-').map(Number);
  return {
    id: `cobro_ctr_1_${anio}_${String(mes).padStart(2, '0')}`,
    inmuebleId: 'inm_1',
    contratoId: 'ctr_1',
    inquilinoId: 'inq_1',
    propietarioId: 'prop_1',
    inmuebleDireccion: 'Calle Mayor 1',
    inmuebleCiudad: 'Valencia',
    inquilinoNombre: 'Ana García',
    inquilinoDni: '12345678A',
    mes,
    anio,
    periodoMesAnio: periodo,
    nombreMes: `${periodo}`,
    importePrevisto: importe,
    importeRecibido: estado === 'PAGADO' || estado === 'RECIBIDO' ? importe : 0,
    fechaVencimiento: `${periodo}-05`,
    fechaPago: estado === 'PAGADO' || estado === 'RECIBIDO' ? `${periodo}-05` : undefined,
    estado,
    historialCambios: [],
  };
}

function crearContrato(parcial: Partial<ContratoFormalizacion> = {}): ContratoFormalizacion {
  return {
    id: 'ctr_1',
    candidatoId: 'inq_1',
    inmuebleId: 'inm_1',
    propietarioId: 'prop_1',
    inmuebleNombre: 'Calle Mayor 1',
    inmuebleDireccion: 'Calle Mayor 1',
    inmuebleCiudad: 'Valencia',
    propietarioNombre: 'Yolanda',
    propietarioDni: '87654321B',
    propietarioDireccion: 'Valencia',
    propietarioTelefono: '600000000',
    propietarioEmail: 'y@test.local',
    propietarioIban: 'ES00',
    candidatoNombre: 'Ana García',
    candidatoDni: '12345678A',
    candidatoTelefono: '611111111',
    candidatoEmail: 'ana@test.local',
    rentaMensual: 600,
    fianzaLegalMeses: 1,
    fianzaLegalImporte: 600,
    garantiaAdicionalMeses: 0,
    garantiaAdicionalImporte: 0,
    fechaInicioContrato: '2026-03-01',
    esVigente: true,
    modalidadAlquiler: 'completo',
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
    estado: 'FORMALIZADO_ACTIVO',
    evaluacionAsegurabilidad: {
      dictamen: 'APTO_RECOMENDADO',
      scoreSolvencia: 90,
      ratioEsfuerzo: 25,
      ingresosNetosMensuales: 2400,
      rentaMensual: 600,
      ingresosSobrantes: 1800,
      antiguedadSuficiente: true,
      documentosValidadosCount: 3,
      documentosObligatoriosCompletos: true,
      puntosPositivos: [],
      factoresRiesgo: [],
      recomendaciones: [],
      primaEstimadaAnual: 0,
      primaEstimadaMensual: 0,
      coberturasSugeridas: { mesesImpago: 0, defensaJuridicaImporte: 0, actosVandalicosImporte: 0 },
    },
    actaEntregaLlaves: {
      fechaEntrega: '2026-03-01',
      juegosLlavesVivienda: 2,
      juegosLlavesPortal: 2,
      juegosLlavesBuzon: 1,
      juegosLlavesGarajeTrastero: 0,
    },
    firmaArrendador: { firmado: true, fecha: '2026-03-01' },
    firmaArrendatario: { firmado: true, fecha: '2026-03-01' },
    fechaCreacion: '2026-03-01T00:00:00.000Z',
    fechaActualizacion: '2026-03-01T00:00:00.000Z',
    historial: [],
    registroCobros: [
      crearCobro('2026-03', 600, 'PAGADO'),
      crearCobro('2026-04', 600, 'INCIDENCIA'),
      crearCobro('2026-05', 600, 'PAGADO'),
    ],
    ...parcial,
  };
}

describe('Reajuste de fechas de contratos y recálculo de cuotas', () => {
  it('ampliar fechaInicio hacia atrás en contrato vigente añade los meses previos y los da por abonados por defecto', () => {
    const contrato = crearContrato({
      fechaInicioContrato: '2026-03-01',
      fechaFinContrato: '2026-06-30',
      esVigente: true,
    });
    const res = reajustarFechasYCuotasContrato(contrato, {
      fechaInicioContrato: '2026-01-01',
      fechaFinContrato: '2026-06-30',
      hoyISO: '2026-06-15',
    });

    expect(res.startYM).toBe('2026-01');
    expect(res.endYM).toBe('2026-06');
    expect(res.mesesAnadidos.map((m) => m.periodoMesAnio)).toEqual(['2026-01', '2026-02', '2026-06']);
    expect(res.mesesAbonados.map((m) => m.periodoMesAnio)).toEqual(['2026-01', '2026-02', '2026-06']);
    expect(res.mesesConservados).toBe(3);

    // La incidencia manual previa de abril se conserva intacta
    const abril = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2026-04');
    expect(abril?.estado).toBe('INCIDENCIA');
    expect(abril?.importeRecibido).toBe(0);

    // Enero y febrero quedan PAGADO con 600 € cada uno
    const enero = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2026-01');
    expect(enero?.estado).toBe('PAGADO');
    expect(enero?.importeRecibido).toBe(600);
  });

  it('reducir fechas (inicio posterior y fin anterior) descuenta los meses que quedan fuera', () => {
    const contrato = crearContrato({
      esVigente: false,
      estado: 'FINALIZADO',
      fechaInicioContrato: '2026-01-01',
      fechaFinContrato: '2026-06-30',
      registroCobros: [
        crearCobro('2026-01', 600, 'PAGADO'),
        crearCobro('2026-02', 600, 'PAGADO'),
        crearCobro('2026-03', 600, 'PAGADO'),
        crearCobro('2026-04', 600, 'PAGADO'),
        crearCobro('2026-05', 600, 'PAGADO'),
        crearCobro('2026-06', 600, 'PAGADO'),
      ],
    });

    const res = reajustarFechasYCuotasContrato(contrato, {
      fechaInicioContrato: '2026-02-01',
      fechaFinContrato: '2026-04-30',
      hoyISO: '2026-12-15',
    });

    expect(res.mesesDescontados.map((m) => m.periodoMesAnio)).toEqual(['2026-01', '2026-05', '2026-06']);
    expect(res.importeDescontado).toBe(1800);
    expect(res.contratoActualizado.registroCobros?.map((c) => c.periodoMesAnio)).toEqual([
      '2026-02',
      '2026-03',
      '2026-04',
    ]);
  });

  it('ampliar un contrato histórico/finalizado marca como PAGADO todos los nuevos meses respetando historialRentas', () => {
    const contrato = crearContrato({
      esVigente: false,
      estado: 'FINALIZADO',
      rentaMensual: 500,
      fechaInicioContrato: '2026-03-01',
      fechaFinContrato: '2026-04-30',
      historialRentas: [
        { id: 'r1', fechaVigencia: '2026-01-01', rentaMensual: 500, registradoEn: '2026-01-01' },
        { id: 'r2', fechaVigencia: '2026-06-01', rentaMensual: 550, registradoEn: '2026-05-15' },
      ],
      registroCobros: [
        crearCobro('2026-03', 500, 'PAGADO'),
        crearCobro('2026-04', 500, 'PAGADO'),
      ],
    });

    const res = reajustarFechasYCuotasContrato(contrato, {
      fechaInicioContrato: '2026-02-01',
      fechaFinContrato: '2026-06-30',
      hoyISO: '2026-12-15',
    });

    expect(res.mesesAnadidos.map((m) => m.periodoMesAnio)).toEqual(['2026-02', '2026-05', '2026-06']);
    expect(res.mesesAbonados.length).toBe(3);
    const junio = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2026-06');
    expect(junio?.importeRecibido).toBe(550);
    expect(junio?.estado).toBe('PAGADO');
  });

  it('en contrato vigente deja los meses futuros (> mes actual) como PENDIENTE y da por abonados solo los vencidos', () => {
    const contrato = crearContrato({
      esVigente: true,
      fechaInicioContrato: '2026-11-01',
      registroCobros: [crearCobro('2026-11', 600, 'PAGADO')],
    });

    const res = reajustarFechasYCuotasContrato(contrato, {
      fechaInicioContrato: '2026-10-01',
      fechaFinContrato: '',
      hoyISO: '2026-12-15',
      limiteMesesFuturos: 2,
    });

    const oct = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2026-10');
    const dic = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2026-12');
    const ene27 = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2027-01');
    const feb27 = res.contratoActualizado.registroCobros?.find((c) => c.periodoMesAnio === '2027-02');

    expect(oct?.estado).toBe('PAGADO');
    expect(dic?.estado).toBe('PAGADO');
    expect(ene27?.estado).toBe('PENDIENTE');
    expect(ene27?.importeRecibido).toBe(0);
    expect(feb27?.estado).toBe('PENDIENTE');
  });

  it('generarPeriodosParaContrato respeta el mes exacto sin desfase UTC y no pasa de fechaFinContrato en vigentes ni finalizados', () => {
    const contrato = crearContrato({
      esVigente: true,
      fechaInicioContrato: '2026-01-01',
      fechaFinContrato: '2026-03-31',
      registroCobros: [],
    });

    const periodos = generarPeriodosParaContrato(contrato, 2);
    expect(periodos.map((p) => p.periodoMesAnio)).toEqual(['2026-01', '2026-02', '2026-03']);
  });
});
