import { contratoPrueba } from '../testing/contratos-prueba';
import { environment } from 'src/environments/environment';
import { DIAS_ALERTA_POR_ESTADO, idEstadoInterno } from '../types/tablero.models';
import { flujoEstados } from './rolesEstados';

// Los estados nuevos de IDEXUD aún no existen en Parámetros (id 0): se simulan sus ids.
jest.mock('src/environments/environment', () => {
  const real = jest.requireActual('src/environments/environment').environment;
  return {
    environment: {
      ...real,
      ESTADOS_INTERNOS: {
        ...real.ESTADOS_INTERNOS,
        EN_REVISION_SUPERVISOR: 99001,
        APROBADO_SUPERVISOR: 99002,
        EN_REVISION_ABOGADO: 99003,
        APROBADO_ABOGADO: 99004,
        FIRMADO_JEFE: 99005,
      },
    },
  };
});
import {
  agruparPor,
  alertaDe,
  calcularAlertas,
  contarPorEstado,
  diasAlerta,
  diasEntre,
  estadoPorId,
  etapasDelEstado,
  etapasInternas,
  porcentaje,
  rolTablero,
  unidadesTablero,
} from './tablero.utils';

describe('tablero.utils', () => {
  const hoy = new Date(2026, 9, 20);

  it('calcula días calendario entre dos fechas', () => {
    expect(diasEntre(new Date(2026, 9, 17, 23, 0), hoy)).toBe(3);
    expect(diasEntre(hoy, new Date(2026, 9, 22))).toBe(2);
  });

  it('traduce los ids de estado general del CRUD', () => {
    expect(estadoPorId(6773)).toBe('porSuscribir');
    expect(estadoPorId(6777)).toBe('enEjecucion');
    expect(estadoPorId(9999)).toBeNull();
    expect(estadoPorId(null)).toBeNull();
  });

  it('usa 3 días por defecto para las alertas sin pasar de 5', () => {
    expect(diasAlerta('porSuscribir')).toBe(3);
    expect(diasAlerta('legalizado')).toBe(3);
  });

  it('decide la vista del tablero según los roles', () => {
    expect(rolTablero(['JEFE_CONTRATACION_RECTOR'])).toBe('JEFE');
    expect(rolTablero(['JEFE_CONTRATACION_IDEXUD'])).toBe('JEFE');
    expect(rolTablero(['ABOGADO_CONTRATACION_IDEXUD'])).toBe('ABOGADO');
    expect(rolTablero(['ABOGADO_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_RECTOR'])).toBe('JEFE');
    // Solo jefe de contratación y abogado tienen tablero
    expect(rolTablero(['PROVEEDOR'])).toBeNull();
    expect(rolTablero(['ADMIN_ARGO'])).toBeNull();
    expect(rolTablero(['ORDENADOR_DEL_GASTO'])).toBeNull();
    expect(rolTablero([])).toBeNull();
    // Solo los cuatro roles exactos, no cualquier rol con el mismo prefijo
    expect(rolTablero(['CONTRATISTA'])).toBeNull();
    expect(rolTablero(['JEFE_CONTRATACION'])).toBeNull();
    expect(rolTablero(['ABOGADO_CONTRATACION_OTRA'])).toBeNull();
  });

  it('cada rol del tablero ve solo su unidad ejecutora', () => {
    expect(unidadesTablero(['JEFE_CONTRATACION_RECTOR'])).toEqual([6818]);
    expect(unidadesTablero(['JEFE_CONTRATACION_IDEXUD'])).toEqual([6819]);
    expect(unidadesTablero(['ABOGADO_CONTRATACION_RECTOR'])).toEqual([6818]);
    expect(unidadesTablero(['ABOGADO_CONTRATACION_IDEXUD', 'CONTRATISTA'])).toEqual([6819]);
    expect(unidadesTablero(['JEFE_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_IDEXUD'])).toEqual([6818, 6819]);
    // La vista de jefe usa las unidades de sus roles de jefe, no las de abogado
    expect(unidadesTablero(['JEFE_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD'])).toEqual([6818]);
    expect(unidadesTablero(['CONTRATISTA'])).toEqual([]);
    expect(unidadesTablero([])).toEqual([]);
  });

  it('cuenta contratos por estado e ignora los que no tienen estado', () => {
    const conteo = contarPorEstado([
      contratoPrueba({ estado: 'porSuscribir' }),
      contratoPrueba({ estado: 'suscrito' }),
      contratoPrueba({ estado: 'suscrito' }),
      contratoPrueba({ estado: null }),
    ]);
    expect(conteo.total).toBe(3);
    expect(conteo.suscrito).toBe(2);
    expect(conteo.declinado).toBe(0);
    expect(porcentaje(conteo.suscrito, conteo.total)).toBe(67);
    expect(porcentaje(1, 0)).toBe(0);
  });

  it('agrupa y ordena de mayor a menor', () => {
    const grupos = agruparPor(
      [
        contratoPrueba({ dependenciaId: 1, dependencia: 'A' }),
        contratoPrueba({ dependenciaId: 2, dependencia: 'B', estado: 'legalizado' }),
        contratoPrueba({ dependenciaId: 2, dependencia: 'B' }),
      ],
      (c) => String(c.dependenciaId),
      (c) => c.dependencia
    );
    expect(grupos.map((g) => g.nombre)).toEqual(['B', 'A']);
    expect(grupos[0].legalizado).toBe(1);
    expect(grupos[0].total).toBe(2);
  });

  describe('alertas', () => {
    it('escribe «día» en singular cuando un estado tiene un umbral menor', () => {
      const estados = ['porSuscribir', 'suscrito', 'legalizado'] as const;
      estados.forEach((e) => (DIAS_ALERTA_POR_ESTADO[e] = 0));
      try {
        expect(estados.map((estado) => alertaDe(contratoPrueba({ estado, diasEnEstado: 1 }), hoy)?.texto)).toEqual([
          'Por suscribir hace 1 día',
          'Suscrito hace 1 día, sin legalizar',
          'Legalizado hace 1 día, sin acta de inicio',
        ]);
      } finally {
        estados.forEach((e) => delete DIAS_ALERTA_POR_ESTADO[e]);
      }
    });

    it('alerta un contrato con más de 3 días en el estado', () => {
      expect(alertaDe(contratoPrueba({ diasEnEstado: 3 }), hoy)).toBeNull();
      const alerta = alertaDe(contratoPrueba({ diasEnEstado: 4 }), hoy)!;
      expect(alerta.tipo).toBe('porSuscribir');
      expect(alerta.prioridad).toBe('media');
      expect(alerta.texto).toBe('Por suscribir hace 4 días');
    });

    it('marca prioridad alta cuando supera el máximo de 5 días', () => {
      const alerta = alertaDe(contratoPrueba({ estado: 'suscrito', diasEnEstado: 6 }), hoy)!;
      expect(alerta.prioridad).toBe('alta');
      expect(alerta.texto).toContain('sin legalizar');
    });

    it('con exactamente 5 días la prioridad sigue siendo media', () => {
      expect(alertaDe(contratoPrueba({ diasEnEstado: 5 }), hoy)!.prioridad).toBe('media');
    });

    it('alerta los contratos en ejecución que vencen dentro del umbral', () => {
      const vence = (fecha: Date | null) =>
        alertaDe(contratoPrueba({ estado: 'enEjecucion', fechaFinal: fecha, diasEnEstado: 40 }), hoy);
      expect(vence(null)).toBeNull();
      expect(vence(new Date(2026, 9, 30))).toBeNull();
      expect(vence(new Date(2026, 9, 1))).toBeNull();
      expect(vence(new Date(2026, 9, 22))!.texto).toBe('Vence en 2 días');
      expect(vence(new Date(2026, 9, 20))!.prioridad).toBe('alta');
      expect(vence(new Date(2026, 9, 21))!.texto).toBe('Vence en 1 día');
    });

    it('en ejecución alerta hasta 3 días antes de vencer, con prioridad media', () => {
      const vence = (fecha: Date) =>
        alertaDe(contratoPrueba({ estado: 'enEjecucion', fechaFinal: fecha }), hoy);
      const alerta = vence(new Date(2026, 9, 23))!;
      expect(alerta.prioridad).toBe('media');
      expect(alerta.texto).toBe('Vence en 3 días');
      expect(vence(new Date(2026, 9, 24))).toBeNull();
    });

    it('no alerta contratos declinados', () => {
      expect(alertaDe(contratoPrueba({ estado: 'declinado', diasEnEstado: 30 }), hoy)).toBeNull();
    });

    it('ordena primero las de prioridad alta y las más urgentes', () => {
      const alertas = calcularAlertas(
        [
          contratoPrueba({ id: 1, diasEnEstado: 4 }),
          contratoPrueba({ id: 2, diasEnEstado: 9 }),
          contratoPrueba({ id: 3, diasEnEstado: 5 }),
          contratoPrueba({ id: 4, diasEnEstado: 1 }),
        ],
        hoy
      );
      expect(alertas.map((a) => a.contrato.id)).toEqual([2, 3, 1]);
    });
  });

  it('agruparPor ignora los contratos sin estado', () => {
    const grupos = agruparPor([{ ...contratoPrueba(), estado: null }], (c) => String(c.dependenciaId), (c) => c.dependencia);
    expect(grupos).toEqual([]);
  });
});

describe('tablero.utils: estados internos', () => {
  const hoy = new Date(2026, 9, 20);
  const EI = environment.ESTADOS_INTERNOS;
  const { RECTORIA, IDEXUD } = environment.UNIDADES_EJECUTORAS;
  const reg = (general: number, interno: number | null, fecha: string, actual = false) => ({
    estado_parametro_id: general,
    estado_interno_parametro_id: interno,
    fecha_creacion: fecha,
    actual,
  });

  it('alerta por los días en el estado interno con un texto breve de la etapa y el estado general', () => {
    const c = contratoPrueba({ estado: 'suscrito', diasEnEstado: 10, estadoInternoId: EI.FIRMAS_COMPLETAS, diasEnEstadoInterno: 4 });
    expect(alertaDe(c, hoy)).toMatchObject({ dias: 4, prioridad: 'media', texto: 'Lleva 4 días en Minuta aprobada · Suscrito' });
  });

  it('no alerta si la etapa interna es reciente aunque el estado general sea antiguo', () => {
    const c = contratoPrueba({ diasEnEstado: 12, estadoInternoId: EI.EN_REVISION_JEFE, diasEnEstadoInterno: 1 });
    expect(alertaDe(c, hoy)).toBeNull();
  });

  it('marca prioridad alta y usa «día» en singular según los días en la etapa interna', () => {
    const alta = contratoPrueba({ estadoInternoId: EI.BORRADOR, diasEnEstadoInterno: 6 });
    expect(alertaDe(alta, hoy)).toMatchObject({ prioridad: 'alta', texto: 'Lleva 6 días en Borrador · Por suscribir' });
  });

  it('sin estado interno conocido conserva el texto y los días del estado general', () => {
    const c = contratoPrueba({ estado: 'legalizado', diasEnEstado: 4, estadoInternoId: 99999, diasEnEstadoInterno: 0 });
    expect(alertaDe(c, hoy)?.texto).toBe('Legalizado hace 4 días, sin acta de inicio');
  });

  it('un contrato legalizado que conserva Firmas completas alerta por los días desde que se legalizó', () => {
    const c = contratoPrueba({ estado: 'legalizado', diasEnEstado: 11, estadoInternoId: EI.FIRMAS_COMPLETAS, diasEnEstadoInterno: 775 });
    expect(alertaDe(c, hoy)).toMatchObject({ dias: 11, prioridad: 'alta', texto: 'Legalizado hace 11 días, sin acta de inicio' });
    const reciente = contratoPrueba({ estado: 'legalizado', diasEnEstado: 2, estadoInternoId: EI.FIRMAS_COMPLETAS, diasEnEstadoInterno: 775 });
    expect(alertaDe(reciente, hoy)).toBeNull();
  });

  it('arma las etapas de cada estado general según el flujo de la unidad', () => {
    expect(etapasDelEstado(RECTORIA, 'porSuscribir')).toEqual([EI.BORRADOR, EI.EN_REVISION_JEFE, EI.APROBADO_JEFE]);
    expect(etapasDelEstado(RECTORIA, 'suscrito')).toEqual([
      idEstadoInterno('EN_REVISION_CONTRAPARTES'),
      EI.EN_FIRMA_ORDENADOR,
      EI.FIRMADO_ORDENADOR,
      EI.EN_FIRMA_CONTRATISTA,
      EI.FIRMADO_CONTRATISTA,
      idEstadoInterno('MINUTA_APROBADA'),
    ]);
    expect(etapasDelEstado(IDEXUD, 'porSuscribir')).toEqual([
      EI.BORRADOR,
      EI.EN_REVISION_SUPERVISOR,
      EI.APROBADO_SUPERVISOR,
      EI.EN_FIRMA_CONTRATISTA,
      EI.FIRMADO_CONTRATISTA,
    ]);
    expect(etapasDelEstado(IDEXUD, 'suscrito')).toEqual([
      EI.EN_REVISION_SUPERVISOR,
      EI.APROBADO_SUPERVISOR,
      EI.EN_REVISION_ABOGADO,
      EI.APROBADO_ABOGADO,
      EI.EN_REVISION_JEFE,
      EI.FIRMADO_JEFE,
      EI.MINUTA_APROBADA,
    ]);
    expect(etapasDelEstado(RECTORIA, 'legalizado')).toEqual([]);
    expect(etapasDelEstado(undefined, 'suscrito')).toEqual([]);
  });

  // Rectoría no se compara: su flujoEstados aún no refleja la firma en paralelo de la #437.
  // IDEXUD (matriz v5): EN_REVISION_SUPERVISOR se repite en Suscrito, así que el recorrido de
  // flujoEstados se compara por tramos.
  it('el catálogo de IDEXUD sigue el orden de su flujoEstados (con ids simulados)', () => {
    const flujo = flujoEstados[IDEXUD];
    const tramo = (inicio: number, pasos: number) => {
      const cadena = [inicio];
      for (let actual = inicio, i = 0; i < pasos; i++) {
        const [automatico, siguiente] = flujo[actual] as [number, number];
        cadena.push(automatico, siguiente);
        actual = siguiente;
      }
      return cadena;
    };
    expect(etapasDelEstado(IDEXUD, 'porSuscribir')).toEqual([EI.BORRADOR, ...tramo(EI.EN_REVISION_SUPERVISOR, 2).slice(0, 4)]);
    expect(etapasDelEstado(IDEXUD, 'suscrito')).toEqual([
      EI.EN_REVISION_SUPERVISOR,
      EI.APROBADO_SUPERVISOR,
      ...tramo(EI.EN_REVISION_ABOGADO, 2),
    ]);
  });

  it('marca las etapas recorridas con la fecha de entrada, la actual y las pendientes del estado general actual', () => {
    const { POR_SUSCRIBIR, SUSCRITO } = environment.ESTADOS_GENERALES;
    const historial = [
      reg(POR_SUSCRIBIR, EI.BORRADOR, '2026-10-01T09:00:00Z'),
      reg(POR_SUSCRIBIR, EI.EN_REVISION_JEFE, '2026-10-02T09:00:00Z'),
      reg(POR_SUSCRIBIR, EI.APROBADO_JEFE, '2026-10-03T09:00:00Z'),
      reg(SUSCRITO, EI.EN_FIRMA_ORDENADOR, '2026-10-03T09:00:01Z'),
      reg(SUSCRITO, EI.FIRMADO_ORDENADOR, '2026-10-06T10:00:00Z'),
      reg(SUSCRITO, EI.EN_FIRMA_CONTRATISTA, '2026-10-06T10:00:01Z', true),
    ];
    const c = contratoPrueba({ estado: 'suscrito', unidadId: RECTORIA, estadoInternoId: EI.EN_FIRMA_CONTRATISTA });
    expect(etapasInternas(c, historial)).toEqual([
      { id: idEstadoInterno('EN_REVISION_CONTRAPARTES'), nombre: 'En revisión de las partes', situacion: 'completada', fecha: null },
      { id: EI.EN_FIRMA_ORDENADOR, nombre: 'En firma del ordenador', situacion: 'completada', fecha: '03/10/2026' },
      { id: EI.FIRMADO_ORDENADOR, nombre: 'Firmado por el ordenador', situacion: 'completada', fecha: '06/10/2026' },
      { id: EI.EN_FIRMA_CONTRATISTA, nombre: 'En firma del contratista', situacion: 'actual', fecha: '06/10/2026' },
      { id: EI.FIRMADO_CONTRATISTA, nombre: 'Firmado por el contratista', situacion: 'pendiente', fecha: null },
      { id: idEstadoInterno('MINUTA_APROBADA'), nombre: 'Minuta aprobada', situacion: 'pendiente', fecha: null },
    ]);
  });

  it('Rectoría: si el contratista firma primero, sus etapas van antes que las del ordenador', () => {
    const { SUSCRITO } = environment.ESTADOS_GENERALES;
    const historial = [
      reg(SUSCRITO, EI.EN_FIRMA_CONTRATISTA, '2026-10-04T09:00:00Z'),
      reg(SUSCRITO, EI.FIRMADO_CONTRATISTA, '2026-10-05T09:00:00Z'),
      reg(SUSCRITO, EI.EN_FIRMA_ORDENADOR, '2026-10-06T09:00:00Z', true),
    ];
    const c = contratoPrueba({ estado: 'suscrito', unidadId: RECTORIA, estadoInternoId: EI.EN_FIRMA_ORDENADOR });
    expect(etapasInternas(c, historial).map((e) => [e.nombre, e.situacion, e.fecha])).toEqual([
      ['En revisión de las partes', 'completada', null],
      ['En firma del contratista', 'completada', '04/10/2026'],
      ['Firmado por el contratista', 'completada', '05/10/2026'],
      ['En firma del ordenador', 'actual', '06/10/2026'],
      ['Firmado por el ordenador', 'pendiente', null],
      ['Minuta aprobada', 'pendiente', null],
    ]);
    // Sin historial se decide por el estado actual
    const sinHistorial = contratoPrueba({ estado: 'suscrito', unidadId: RECTORIA, estadoInternoId: EI.FIRMADO_CONTRATISTA });
    expect(etapasInternas(sinHistorial, []).map((e) => e.situacion)).toEqual([
      'completada', 'completada', 'actual', 'pendiente', 'pendiente', 'pendiente',
    ]);
  });

  it('Firmas completas y Minuta aprobada comparten el id 6817: es la última etapa en Rectoría e IDEXUD', () => {
    expect(EI.FIRMAS_COMPLETAS).toBe(EI.MINUTA_APROBADA);
    const c = contratoPrueba({ estado: 'suscrito', unidadId: RECTORIA, estadoInternoId: EI.FIRMAS_COMPLETAS });
    const etapas = etapasInternas(c, []);
    expect(etapas.map((e) => e.situacion)).toEqual(['completada', 'completada', 'completada', 'completada', 'completada', 'actual']);
    expect(etapas[5].nombre).toBe('Minuta aprobada');
    const idexud = contratoPrueba({ estado: 'suscrito', unidadId: IDEXUD, estadoInternoId: EI.MINUTA_APROBADA });
    expect(etapasInternas(idexud, []).map((e) => e.situacion)).toEqual([
      'completada', 'completada', 'completada', 'completada', 'completada', 'completada', 'actual',
    ]);
  });

  it('un rechazo ocupa el lugar de Borrador y toma la fecha de la vuelta más reciente', () => {
    const { POR_SUSCRIBIR } = environment.ESTADOS_GENERALES;
    const historial = [
      reg(POR_SUSCRIBIR, EI.BORRADOR, '2026-10-01T09:00:00Z'),
      reg(POR_SUSCRIBIR, EI.EN_REVISION_JEFE, '2026-10-02T09:00:00Z'),
      reg(POR_SUSCRIBIR, EI.RECHAZADO, '2026-10-05T09:00:00Z', true),
    ];
    const c = contratoPrueba({ unidadId: RECTORIA, estadoInternoId: EI.RECHAZADO });
    const etapas = etapasInternas(c, historial);
    expect(etapas.map((e) => [e.nombre, e.situacion, e.fecha])).toEqual([
      ['Rechazado', 'actual', '05/10/2026'],
      ['En revisión del jefe', 'pendiente', null],
      ['Aprobado por el jefe', 'pendiente', null],
    ]);
  });

  it('sin el estado interno en el flujo deja todas las etapas pendientes; sin etapas no arma nada', () => {
    const c = contratoPrueba({ unidadId: RECTORIA, estadoInternoId: null });
    expect(etapasInternas(c, []).every((e) => e.situacion === 'pendiente')).toBe(true);
    expect(etapasInternas(contratoPrueba({ estado: 'legalizado', unidadId: RECTORIA }), [])).toEqual([]);
  });
});
