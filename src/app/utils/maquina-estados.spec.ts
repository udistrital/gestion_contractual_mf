import { environment } from 'src/environments/environment';
import {
  EVENTOS,
  Evento,
  ROLES,
  TRANSICIONES,
  TransicionEstado,
  eventosDisponibles,
  pasosDeAprobacion,
  resolverTransicion,
  rolEnTurno,
  transicionActiva,
} from './maquina-estados';

const { ESTADOS_INTERNOS: EI, ESTADOS_GENERALES: EG, UNIDADES_EJECUTORAS: UE } = environment;

const UNIDADES = [
  {
    nombre: 'Rectoría',
    id: UE.RECTORIA,
    filas: 17,
    abogado: ROLES.ABOGADO_RECTORIA,
    ultimaFirma: EI.FIRMADO_CONTRATISTA,
  },
  {
    nombre: 'IDEXUD',
    id: UE.IDEXUD,
    filas: 16,
    abogado: ROLES.ABOGADO_IDEXUD,
    ultimaFirma: EI.FIRMADO_ORDENADOR,
  },
];

const TODOS_LOS_ESTADOS: Array<number | null> = [null, ...Object.values(EI)];
const TODOS_LOS_EVENTOS = Object.values(EVENTOS) as Evento[];
const TODOS_LOS_ROLES = [...Object.values(ROLES), 'ADMIN_ARGO'];

const claveDe = (origen: number | null, evento: string, rol?: string) =>
  `${origen}|${evento}|${rol ?? ''}`;

/** Combinaciones (origen, evento, rol) que la tabla permite. */
function permitidas(transiciones: TransicionEstado[]): Set<string> {
  const claves = new Set<string>();
  transiciones.forEach((t) =>
    t.origen.forEach((origen) =>
      t.roles.length === 0
        ? TODOS_LOS_ROLES.forEach((rol) => claves.add(claveDe(origen, t.evento, rol)))
        : t.roles.forEach((rol) => claves.add(claveDe(origen, t.evento, rol)))
    )
  );
  return claves;
}

describe('maquina-estados', () => {
  UNIDADES.forEach(({ nombre, id, filas }) => {
    describe(nombre, () => {
      const transiciones = TRANSICIONES[id];

      it(`define las ${filas} transiciones de la matriz`, () => {
        expect(transiciones).toHaveLength(filas);
      });

      it('resuelve cada fila de la matriz para sus roles y estados de origen', () => {
        transiciones.forEach((t) => {
          t.origen.forEach((origen) => {
            const roles = t.roles.length ? t.roles : [undefined];
            roles.forEach((rol) => {
              expect(resolverTransicion(id, origen, t.evento, rol)).toBe(t);
            });
          });
        });
      });

      it('rechaza toda combinación de estado, evento y rol que no figura en la matriz', () => {
        const validas = permitidas(transiciones);
        TODOS_LOS_ESTADOS.forEach((origen) =>
          TODOS_LOS_EVENTOS.forEach((evento) =>
            TODOS_LOS_ROLES.forEach((rol) => {
              const resultado = resolverTransicion(id, origen, evento, rol);
              if (validas.has(claveDe(origen, evento, rol))) {
                expect(resultado).not.toBeNull();
              } else {
                expect(resultado).toBeNull();
              }
            })
          )
        );
      });

      it('exige un rol cuando la transición tiene actor', () => {
        expect(resolverTransicion(id, EI.EN_REVISION_JEFE, EVENTOS.APROBAR)).toBeNull();
      });

      it('solo crea el contrato en BORRADOR desde un estado inicial vacío', () => {
        const creacion = transiciones.filter((t) => t.origen.includes(null));
        expect(creacion.map((t) => t.destino)).toEqual([EI.BORRADOR]);
      });

      it('no tiene transiciones de salida desde los estados finales', () => {
        [EI.FIRMAS_COMPLETAS, EI.DECLINADO].forEach((final) => {
          expect(transiciones.filter((t) => t.origen.includes(final))).toEqual([]);
        });
      });

      it('trata de forma explícita todos los estados del catálogo que aplican a la unidad', () => {
        const usados = new Set<number>();
        transiciones.forEach((t) => {
          usados.add(t.destino);
          t.origen.forEach((o) => o !== null && usados.add(o));
        });
        // En Rectoría las partes cierran en MINUTA_APROBADA (C17): sin revisión del abogado (a).
        const soloIdexud = [
          'EN_REVISION_ORDENADOR',
          'REVISADO_ORDENADOR',
          'AJUSTE_CONTRATISTA',
          'FIRMAS_COMPLETAS',
        ];
        const soloRectoria = ['ENVIADO_SIN_APROBACION', 'EN_REVISION_CONTRAPARTES', 'MINUTA_APROBADA'];
        const noAplican = id === UE.IDEXUD ? soloRectoria : soloIdexud;
        // Por nombre: dos estados sin id en Parámetros comparten el 0.
        const esperados = new Set(
          Object.entries(EI)
            .filter(([nombre]) => !noAplican.includes(nombre))
            .map(([, estado]) => estado)
        );
        expect([...usados].sort()).toEqual([...esperados].sort());
      });
    });
  });

  describe('revisión del contrato firmado por el abogado (a)', () => {
    it('Rectoría: no hay revisión del abogado (a) tras las firmas; la tabla cierra en MINUTA_APROBADA (C17)', () => {
      const rectoria = TRANSICIONES[UE.RECTORIA];
      expect(rectoria.filter((t) => t.roles.includes(ROLES.ABOGADO_RECTORIA)).map((t) => t.destino))
        .toEqual([EI.BORRADOR, EI.EN_REVISION_JEFE, EI.DECLINADO]);
      expect(rectoria.filter((t) => t.destino === EI.FIRMAS_COMPLETAS)).toEqual([]);
      // Por evento: MINUTA_APROBADA comparte el 0 con otros estados aún sin id.
      expect(rectoria.filter((t) => t.evento === EVENTOS.AUTOMATICO)).toEqual([
        expect.objectContaining({
          origen: [EI.FIRMADO_ORDENADOR, EI.FIRMADO_CONTRATISTA],
          destino: EI.MINUTA_APROBADA,
          roles: [],
          firmas: 'completas',
        }),
      ]);
    });

    UNIDADES.filter(({ id }) => id === UE.IDEXUD).forEach(({ nombre, id, abogado, ultimaFirma }) => {
      it(`${nombre}: solo el «No» del abogado (a) tras la última firma registra FIRMAS_COMPLETAS`, () => {
        const hacia = TRANSICIONES[id].filter((t) => t.destino === EI.FIRMAS_COMPLETAS);
        expect(hacia).toHaveLength(1);
        expect(hacia[0]).toMatchObject({
          origen: [ultimaFirma],
          evento: EVENTOS.APROBAR,
          roles: [abogado],
        });
      });

      it(`${nombre}: el «Sí» del abogado (a) pasa por AJUSTE_CONTRATISTA y vuelve a la firma del contratista`, () => {
        const ajuste = resolverTransicion(id, ultimaFirma, EVENTOS.SOLICITAR_AJUSTE, abogado);
        expect(ajuste).toMatchObject({
          destino: EI.AJUSTE_CONTRATISTA,
          estadoGeneral: EG.SUSCRITO,
        });
        expect(
          resolverTransicion(id, EI.AJUSTE_CONTRATISTA, EVENTOS.ENVIAR_A_CONTRATISTA, abogado)
            ?.destino
        ).toBe(EI.EN_FIRMA_CONTRATISTA);
      });

      it(`${nombre}: la última firma no avanza sola ni por otro rol`, () => {
        expect(resolverTransicion(id, ultimaFirma, EVENTOS.AUTOMATICO)).toBeNull();
        [ROLES.ORDENADOR, ROLES.PROVEEDOR].forEach((rol) => {
          expect(resolverTransicion(id, ultimaFirma, EVENTOS.APROBAR, rol)).toBeNull();
          expect(resolverTransicion(id, ultimaFirma, EVENTOS.SOLICITAR_AJUSTE, rol)).toBeNull();
        });
      });
    });
  });

  it('no permite al ordenador de IDEXUD rechazar en EN_FIRMA_ORDENADOR (E13 sin compuerta)', () => {
    expect(
      resolverTransicion(UE.IDEXUD, EI.EN_FIRMA_ORDENADOR, EVENTOS.RECHAZAR, ROLES.ORDENADOR)
    ).toBeNull();
  });

  it('no permite declinar desde estados distintos de BORRADOR y RECHAZADO', () => {
    UNIDADES.forEach(({ id }) => {
      const abogado = id === UE.RECTORIA ? ROLES.ABOGADO_RECTORIA : ROLES.ABOGADO_IDEXUD;
      expect(resolverTransicion(id, EI.EN_REVISION_JEFE, EVENTOS.DECLINAR, abogado)).toBeNull();
      expect(resolverTransicion(id, EI.BORRADOR, EVENTOS.DECLINAR, abogado)?.destino).toBe(
        EI.DECLINADO
      );
      expect(resolverTransicion(id, EI.RECHAZADO, EVENTOS.DECLINAR, abogado)?.destino).toBe(
        EI.DECLINADO
      );
    });
  });

  it('no permite a un jefe actuar en la otra unidad ejecutora', () => {
    expect(
      resolverTransicion(UE.IDEXUD, EI.EN_REVISION_JEFE, EVENTOS.APROBAR, ROLES.JEFE_RECTORIA)
    ).toBeNull();
    expect(
      resolverTransicion(UE.RECTORIA, EI.EN_REVISION_JEFE, EVENTOS.APROBAR, ROLES.JEFE_IDEXUD)
    ).toBeNull();
  });
});

describe('maquina-estados: consultas para el flujo', () => {
  const R = UE.RECTORIA;
  const I = UE.IDEXUD;
  const destinos = (pasos: TransicionEstado[]) => pasos.map((t) => t.destino);

  describe('unidad sin flujo', () => {
    it('una unidad distinta de Rectoría e IDEXUD no admite transiciones', () => {
      expect(rolEnTurno(9999, EI.BORRADOR, [ROLES.ABOGADO_RECTORIA])).toBe('');
      expect(pasosDeAprobacion(9999, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA)).toEqual([]);
    });
  });

  describe('rolEnTurno', () => {
    it('elige el rol de la unidad del contrato aunque el usuario tenga roles de ambas', () => {
      const roles = [ROLES.JEFE_IDEXUD, ROLES.JEFE_RECTORIA];
      expect(rolEnTurno(R, EI.EN_REVISION_JEFE, roles)).toBe(ROLES.JEFE_RECTORIA);
      expect(rolEnTurno(I, EI.EN_REVISION_JEFE, roles)).toBe(ROLES.JEFE_IDEXUD);
    });

    it('la firma del contratista es del rol PROVEEDOR, no de CONTRATISTA', () => {
      expect(rolEnTurno(R, EI.EN_FIRMA_CONTRATISTA, [ROLES.PROVEEDOR])).toBe(ROLES.PROVEEDOR);
      expect(rolEnTurno(R, EI.EN_FIRMA_CONTRATISTA, ['CONTRATISTA'])).toBe('');
    });

    it('IDEXUD da el turno al abogado (a) tras la última firma; Rectoría, a la parte que falta', () => {
      expect(rolEnTurno(I, EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_IDEXUD])).toBe(
        ROLES.ABOGADO_IDEXUD
      );
      expect(rolEnTurno(R, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_RECTORIA])).toBe('');
      expect(rolEnTurno(R, EI.FIRMADO_CONTRATISTA, [ROLES.ORDENADOR])).toBe(ROLES.ORDENADOR);
      expect(rolEnTurno(R, EI.FIRMADO_ORDENADOR, [ROLES.PROVEEDOR])).toBe(ROLES.PROVEEDOR);
    });

    it('devuelve vacío para un usuario sin rol en ese estado o en un estado final', () => {
      expect(rolEnTurno(R, EI.EN_REVISION_JEFE, [ROLES.ABOGADO_RECTORIA, 'ADMIN_ARGO'])).toBe('');
      expect(rolEnTurno(R, EI.FIRMAS_COMPLETAS, Object.values(ROLES))).toBe('');
    });

    it('registra (origen vacío) solo con el abogado (a) de la unidad', () => {
      expect(rolEnTurno(R, null, [ROLES.ABOGADO_RECTORIA])).toBe(ROLES.ABOGADO_RECTORIA);
      expect(rolEnTurno(R, null, [ROLES.ABOGADO_IDEXUD])).toBe('');
    });
  });

  describe('eventosDisponibles', () => {
    it('el abogado (a) en BORRADOR o RECHAZADO puede enviar al jefe y declinar', () => {
      [EI.BORRADOR, EI.RECHAZADO].forEach((estado) =>
        expect(eventosDisponibles(R, estado, [ROLES.ABOGADO_RECTORIA]).sort()).toEqual(
          [EVENTOS.DECLINAR, EVENTOS.ENVIAR_A_JEFE].sort()
        )
      );
    });

    it('el ordenador de IDEXUD no puede rechazar en EN_FIRMA_ORDENADOR', () => {
      expect(eventosDisponibles(I, EI.EN_FIRMA_ORDENADOR, [ROLES.ORDENADOR])).toEqual([
        EVENTOS.FIRMAR,
      ]);
    });
  });

  describe('pasosDeAprobacion', () => {
    // Con id, la aprobación continúa a EN_REVISION_CONTRAPARTES (ver el describe con los ids).
    (EI.EN_REVISION_CONTRAPARTES === 0 ? it : it.skip)(
      'Rectoría: mientras EN_REVISION_CONTRAPARTES esté en 0, aprobar del jefe solo registra APROBADO_JEFE',
      () => {
        const pasos = pasosDeAprobacion(R, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA);
        expect(destinos(pasos)).toEqual([EI.APROBADO_JEFE]);
        expect(
          transicionActiva(R, EI.APROBADO_JEFE, EVENTOS.ENVIAR_A_ORDENADOR, ROLES.JEFE_RECTORIA)
        ).toBeNull();
      }
    );

    it('Rectoría: la primera firma de cada parte se detiene en su FIRMADO', () => {
      expect(destinos(pasosDeAprobacion(R, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR))).toEqual([
        EI.FIRMADO_ORDENADOR,
      ]);
      expect(destinos(pasosDeAprobacion(R, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR))).toEqual([
        EI.FIRMADO_CONTRATISTA,
      ]);
    });

    it('Rectoría: el abogado (a) no registra pasos tras las firmas', () => {
      expect(pasosDeAprobacion(R, EI.FIRMADO_CONTRATISTA, ROLES.ABOGADO_RECTORIA)).toEqual([]);
      expect(pasosDeAprobacion(R, EI.FIRMADO_ORDENADOR, ROLES.ABOGADO_RECTORIA)).toEqual([]);
    });

    it('IDEXUD: revisión del ordenador, firma del contratista con paso automático y firma final', () => {
      expect(destinos(pasosDeAprobacion(I, EI.EN_REVISION_JEFE, ROLES.JEFE_IDEXUD))).toEqual([
        EI.APROBADO_JEFE,
        EI.EN_REVISION_ORDENADOR,
      ]);
      expect(destinos(pasosDeAprobacion(I, EI.EN_REVISION_ORDENADOR, ROLES.ORDENADOR))).toEqual([
        EI.REVISADO_ORDENADOR,
        EI.EN_FIRMA_CONTRATISTA,
      ]);
      expect(destinos(pasosDeAprobacion(I, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR))).toEqual([
        EI.FIRMADO_CONTRATISTA,
        EI.EN_FIRMA_ORDENADOR,
      ]);
      expect(destinos(pasosDeAprobacion(I, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR))).toEqual([
        EI.FIRMADO_ORDENADOR,
      ]);
      expect(
        destinos(pasosDeAprobacion(I, EI.FIRMADO_ORDENADOR, ROLES.ABOGADO_IDEXUD))
      ).toEqual([EI.FIRMAS_COMPLETAS]);
    });

    it('no hay pasos para un rol sin turno, otra unidad o un estado final', () => {
      expect(pasosDeAprobacion(R, EI.EN_REVISION_JEFE, ROLES.JEFE_IDEXUD)).toEqual([]);
      expect(pasosDeAprobacion(R, EI.EN_REVISION_JEFE, ROLES.ABOGADO_RECTORIA)).toEqual([]);
      expect(pasosDeAprobacion(R, EI.FIRMAS_COMPLETAS, ROLES.ABOGADO_RECTORIA)).toEqual([]);
      expect(pasosDeAprobacion(R, EI.DECLINADO, ROLES.ABOGADO_RECTORIA)).toEqual([]);
    });
  });

  describe('transicionActiva', () => {
    it('resuelve enviar, rechazar y declinar como resolverTransicion', () => {
      expect(
        transicionActiva(R, EI.BORRADOR, EVENTOS.ENVIAR_A_JEFE, ROLES.ABOGADO_RECTORIA)?.destino
      ).toBe(EI.EN_REVISION_JEFE);
      expect(
        transicionActiva(R, EI.EN_FIRMA_ORDENADOR, EVENTOS.RECHAZAR, ROLES.ORDENADOR)?.destino
      ).toBe(EI.RECHAZADO);
      expect(transicionActiva(R, EI.EN_REVISION_JEFE, EVENTOS.DECLINAR, ROLES.ABOGADO_RECTORIA)).toBeNull();
    });
  });

  // Mientras Parámetros no cree AJUSTE_CONTRATISTA (id 0), el «Sí» del abogado (a) no se conecta.
  (EI.AJUSTE_CONTRATISTA === 0 ? describe : describe.skip)('estado sin id', () => {
    it('no ofrece el «Sí» del abogado (a) ni el retorno desde AJUSTE_CONTRATISTA', () => {
      expect(eventosDisponibles(I, EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_IDEXUD])).toEqual([
        EVENTOS.APROBAR,
      ]);
      expect(
        transicionActiva(I, EI.FIRMADO_ORDENADOR, EVENTOS.SOLICITAR_AJUSTE, ROLES.ABOGADO_IDEXUD)
      ).toBeNull();
    });
  });

  // Mientras Parámetros no cree ENVIADO_SIN_APROBACION (id 0), el jefe no puede continuar sin aprobación.
  (EI.ENVIADO_SIN_APROBACION === 0 ? describe : describe.skip)('ENVIADO_SIN_APROBACION sin id', () => {
    it('no ofrece continuar sin aprobación al jefe de Rectoría', () => {
      expect(eventosDisponibles(R, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA])).not.toContain(
        EVENTOS.CONTINUAR_SIN_APROBACION
      );
      expect(
        transicionActiva(R, EI.EN_REVISION_JEFE, EVENTOS.CONTINUAR_SIN_APROBACION, ROLES.JEFE_RECTORIA)
      ).toBeNull();
    });
  });
});

describe('maquina-estados: Rectoría con los ids de Parámetros, sin aprobación del jefe y tomar para firma', () => {
  const ID_SIN_APROBACION = 99998;
  const ID_CONTRAPARTES = 99997;
  const ID_MINUTA_APROBADA = 99996;
  let maquina: typeof import('./maquina-estados');

  beforeAll(() => {
    // Copia aislada de los módulos: los ids se asignan solo en ella, antes de cargar la tabla.
    jest.isolateModules(() => {
      const estados = jest.requireActual<typeof import('src/environments/environment')>(
        'src/environments/environment'
      ).environment.ESTADOS_INTERNOS;
      estados.ENVIADO_SIN_APROBACION = ID_SIN_APROBACION;
      estados.EN_REVISION_CONTRAPARTES = ID_CONTRAPARTES;
      estados.MINUTA_APROBADA = ID_MINUTA_APROBADA;
      maquina = jest.requireActual<typeof import('./maquina-estados')>('./maquina-estados');
    });
  });

  it('el jefe de Rectoría puede continuar sin aprobación desde EN_REVISION_JEFE', () => {
    expect(
      maquina.eventosDisponibles(UE.RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA])
    ).toContain(EVENTOS.CONTINUAR_SIN_APROBACION);
  });

  it('C6 registra ENVIADO_SIN_APROBACION (no APROBADO_JEFE) y C8 continúa a EN_REVISION_CONTRAPARTES', () => {
    const c15 = maquina.transicionActiva(
      UE.RECTORIA,
      EI.EN_REVISION_JEFE,
      EVENTOS.CONTINUAR_SIN_APROBACION,
      ROLES.JEFE_RECTORIA
    );
    expect(c15).toMatchObject({ destino: ID_SIN_APROBACION, estadoGeneral: EG.POR_SUSCRIBIR });
    const c16 = maquina.transicionActiva(
      UE.RECTORIA,
      ID_SIN_APROBACION,
      EVENTOS.ENVIAR_A_ORDENADOR,
      ROLES.JEFE_RECTORIA
    );
    expect(c16).toMatchObject({ destino: ID_CONTRAPARTES, estadoGeneral: EG.SUSCRITO });
  });

  it('solo el jefe de Rectoría, solo desde EN_REVISION_JEFE y no en IDEXUD', () => {
    const { RECTORIA, IDEXUD } = UE;
    const evento = EVENTOS.CONTINUAR_SIN_APROBACION;
    expect(maquina.transicionActiva(RECTORIA, EI.EN_REVISION_JEFE, evento, ROLES.ABOGADO_RECTORIA)).toBeNull();
    expect(maquina.transicionActiva(RECTORIA, EI.EN_REVISION_JEFE, evento, ROLES.JEFE_IDEXUD)).toBeNull();
    expect(maquina.transicionActiva(RECTORIA, EI.BORRADOR, evento, ROLES.JEFE_RECTORIA)).toBeNull();
    expect(maquina.transicionActiva(IDEXUD, EI.EN_REVISION_JEFE, evento, ROLES.JEFE_IDEXUD)).toBeNull();
  });

  it('la aprobación del jefe (individual y masiva) pasa por APROBADO_JEFE a EN_REVISION_CONTRAPARTES', () => {
    const pasos = maquina.pasosDeAprobacion(UE.RECTORIA, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA);
    expect(pasos.map((t) => t.destino)).toEqual([EI.APROBADO_JEFE, ID_CONTRAPARTES]);
    expect(pasos.map((t) => t.estadoGeneral)).toEqual([EG.POR_SUSCRIBIR, EG.SUSCRITO]);
  });

  it('tomar para firma: en EN_REVISION_CONTRAPARTES el ordenador y el proveedor pueden tomarlo, nadie más', () => {
    const { RECTORIA } = UE;
    const evento = EVENTOS.TOMAR_PARA_FIRMA;
    expect(maquina.transicionActiva(RECTORIA, ID_CONTRAPARTES, evento, ROLES.ORDENADOR)).toMatchObject({
      destino: EI.EN_FIRMA_ORDENADOR,
      estadoGeneral: EG.SUSCRITO,
    });
    expect(maquina.transicionActiva(RECTORIA, ID_CONTRAPARTES, evento, ROLES.PROVEEDOR)).toMatchObject({
      destino: EI.EN_FIRMA_CONTRATISTA,
      estadoGeneral: EG.SUSCRITO,
    });
    [ROLES.JEFE_RECTORIA, ROLES.ABOGADO_RECTORIA].forEach((rol) =>
      expect(maquina.transicionActiva(RECTORIA, ID_CONTRAPARTES, evento, rol)).toBeNull()
    );
    expect(
      maquina.eventosDisponibles(RECTORIA, ID_CONTRAPARTES, [ROLES.JEFE_RECTORIA, ROLES.ABOGADO_RECTORIA])
    ).toEqual([]);
  });

  it('tomar para firma: cuando una parte lo tomó, la otra ya no puede tomarlo', () => {
    const evento = EVENTOS.TOMAR_PARA_FIRMA;
    expect(maquina.transicionActiva(UE.RECTORIA, EI.EN_FIRMA_ORDENADOR, evento, ROLES.PROVEEDOR)).toBeNull();
    expect(maquina.transicionActiva(UE.RECTORIA, EI.EN_FIRMA_CONTRATISTA, evento, ROLES.ORDENADOR)).toBeNull();
  });

  describe('segunda firma (C15, C16) y cierre (C17)', () => {
    const { RECTORIA } = UE;
    const evento = EVENTOS.TOMAR_PARA_FIRMA;
    // Historial hasta la primera firma, del más antiguo al actual.
    const ordenadorFirmo = () => [ID_CONTRAPARTES, EI.EN_FIRMA_ORDENADOR, EI.FIRMADO_ORDENADOR];
    const contratistaFirmo = () => [ID_CONTRAPARTES, EI.EN_FIRMA_CONTRATISTA, EI.FIRMADO_CONTRATISTA];

    it('C15: firmó el ordenador; solo el contratista lo toma para su firma', () => {
      const historial = ordenadorFirmo();
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_ORDENADOR, evento, ROLES.PROVEEDOR, historial)
      ).toMatchObject({ destino: EI.EN_FIRMA_CONTRATISTA, estadoGeneral: EG.SUSCRITO });
      expect(
        maquina.eventosDisponibles(RECTORIA, EI.FIRMADO_ORDENADOR, Object.values(ROLES), historial)
      ).toEqual([evento]);
      // El ordenador ya no envía al contratista (fila retirada de la tabla).
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_ORDENADOR, EVENTOS.ENVIAR_A_CONTRATISTA, ROLES.ORDENADOR)
      ).toBeNull();
    });

    it('C16: firmó el contratista; solo el ordenador lo toma para su firma', () => {
      const historial = contratistaFirmo();
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_CONTRATISTA, evento, ROLES.ORDENADOR, historial)
      ).toMatchObject({ destino: EI.EN_FIRMA_ORDENADOR, estadoGeneral: EG.SUSCRITO });
      expect(
        maquina.eventosDisponibles(RECTORIA, EI.FIRMADO_CONTRATISTA, Object.values(ROLES), historial)
      ).toEqual([evento]);
    });

    it('la primera firma no cierra: se detiene en su FIRMADO', () => {
      expect(
        maquina
          .pasosDeAprobacion(RECTORIA, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR, [ID_CONTRAPARTES, EI.EN_FIRMA_ORDENADOR])
          .map((t) => t.destino)
      ).toEqual([EI.FIRMADO_ORDENADOR]);
    });

    it('C17: la segunda firma es un solo paso; MINUTA_APROBADA la registra el MID', () => {
      const tomadoPorContratista = [...ordenadorFirmo(), EI.EN_FIRMA_CONTRATISTA];
      expect(
        maquina
          .pasosDeAprobacion(RECTORIA, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR, tomadoPorContratista)
          .map((t) => t.destino)
      ).toEqual([EI.FIRMADO_CONTRATISTA]);

      const tomadoPorOrdenador = [...contratistaFirmo(), EI.EN_FIRMA_ORDENADOR];
      expect(
        maquina
          .pasosDeAprobacion(RECTORIA, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR, tomadoPorOrdenador)
          .map((t) => t.destino)
      ).toEqual([EI.FIRMADO_ORDENADOR]);

      // La fila C17 sigue en la tabla (igual que en la matriz), marcada como del servidor.
      const c17 = maquina.TRANSICIONES[RECTORIA].filter(maquina.registraElServidor);
      expect(c17).toEqual([
        expect.objectContaining({
          evento: EVENTOS.AUTOMATICO,
          destino: ID_MINUTA_APROBADA,
          estadoGeneral: EG.SUSCRITO,
          roles: [],
        }),
      ]);
    });

    it('con las dos firmas nadie vuelve a tomarlo', () => {
      const ambas = [...ordenadorFirmo(), EI.EN_FIRMA_CONTRATISTA, EI.FIRMADO_CONTRATISTA];
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_CONTRATISTA, evento, ROLES.ORDENADOR, ambas)
      ).toBeNull();
      expect(
        maquina.eventosDisponibles(RECTORIA, EI.FIRMADO_CONTRATISTA, Object.values(ROLES), ambas)
      ).toEqual([]);
    });

    it('las firmas de una ronda anterior (antes de un rechazo) no cuentan', () => {
      const historial = [
        ...ordenadorFirmo(),
        EI.EN_FIRMA_CONTRATISTA,
        EI.RECHAZADO,
        EI.EN_REVISION_JEFE,
        EI.APROBADO_JEFE,
        ...contratistaFirmo(),
      ];
      expect(maquina.firmasDeLaRonda(historial)).toEqual({ ordenador: false, contratista: true });
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_CONTRATISTA, evento, ROLES.ORDENADOR, historial)
      ).not.toBeNull();
    });

    it('sin EN_REVISION_CONTRAPARTES en el historial (flujo anterior), el rechazo también cierra la ronda', () => {
      const historial = [
        EI.BORRADOR,
        EI.EN_REVISION_JEFE,
        EI.APROBADO_JEFE,
        EI.EN_FIRMA_CONTRATISTA,
        EI.FIRMADO_CONTRATISTA,
        EI.RECHAZADO,
        EI.EN_REVISION_JEFE,
        EI.APROBADO_JEFE,
        EI.EN_FIRMA_ORDENADOR,
        EI.FIRMADO_ORDENADOR,
      ];
      expect(maquina.firmasDeLaRonda(historial)).toEqual({ ordenador: true, contratista: false });
      // Falta la firma del contratista: C15 y no el cierre (C17).
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_ORDENADOR, evento, ROLES.PROVEEDOR, historial)
      ).not.toBeNull();
      expect(
        maquina.transicionActiva(RECTORIA, EI.FIRMADO_ORDENADOR, EVENTOS.AUTOMATICO, undefined, historial)
      ).toBeNull();
    });
  });
});
