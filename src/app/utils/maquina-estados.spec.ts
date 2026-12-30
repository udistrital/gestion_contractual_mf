import { environment } from 'src/environments/environment';
import {
  EVENTOS,
  Evento,
  ROLES,
  TRANSICIONES,
  TransicionEstado,
  esFirmaDelJefe,
  eventosDisponibles,
  pasosDeAprobacion,
  registraElServidor,
  resolverTransicion,
  rolEnTurno,
  transicionActiva,
} from './maquina-estados';

const { ESTADOS_INTERNOS: EI, ESTADOS_GENERALES: EG, UNIDADES_EJECUTORAS: UE } = environment;

const UNIDADES = [
  {
    nombre: 'Rectoría',
    id: UE.RECTORIA,
    filas: 18,
    abogado: ROLES.ABOGADO_RECTORIA,
    ultimaFirma: EI.FIRMADO_CONTRATISTA,
  },
  {
    nombre: 'IDEXUD',
    id: UE.IDEXUD,
    filas: 19,
    abogado: ROLES.ABOGADO_IDEXUD,
    ultimaFirma: EI.FIRMADO_JEFE,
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
        [EI.MINUTA_APROBADA, EI.DECLINADO].forEach((final) => {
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
        // IDEXUD (matriz v5) también cierra en MINUTA_APROBADA (6817).
        const soloIdexud = [
          'EN_REVISION_SUPERVISOR',
          'APROBADO_SUPERVISOR',
          'EN_VALIDACION_FIRMA_SUPERVISOR',
          'VALIDADA_SUPERVISOR',
          'EN_REVISION_ABOGADO',
          'APROBADO_ABOGADO',
          'FIRMADO_JEFE',
        ];
        const soloRectoria = [
          'APROBADO_JEFE',
          'ENVIADO_SIN_APROBACION',
          'EN_REVISION_CONTRAPARTES',
          'EN_FIRMA_ORDENADOR',
          'FIRMADO_ORDENADOR',
        ];
        const noAplican = id === UE.IDEXUD ? soloRectoria : soloIdexud;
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
        .toEqual([EI.BORRADOR, EI.EN_REVISION_JEFE, EI.DECLINADO, EI.RECHAZADO, EI.RECHAZADO]);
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
      it(`${nombre}: el abogado (a) revisa la minuta firmada antes de la firma del jefe (E13, E14, E15)`, () => {
        expect(resolverTransicion(id, EI.EN_REVISION_ABOGADO, EVENTOS.APROBAR, abogado)?.destino).toBe(
          EI.APROBADO_ABOGADO
        );
        expect(resolverTransicion(id, EI.EN_REVISION_ABOGADO, EVENTOS.RECHAZAR, abogado)).toMatchObject({
          destino: EI.EN_VALIDACION_FIRMA_SUPERVISOR,
          estadoGeneral: EG.SUSCRITO,
        });
        expect(
          resolverTransicion(id, EI.APROBADO_ABOGADO, EVENTOS.ENVIAR_A_FIRMA_JEFE, abogado)?.destino
        ).toBe(EI.EN_REVISION_JEFE);
      });

      it(`${nombre}: la firma del jefe cierra en MINUTA_APROBADA sin actor (E18) y nadie más la registra`, () => {
        expect(resolverTransicion(id, ultimaFirma, EVENTOS.AUTOMATICO)).toMatchObject({
          destino: EI.MINUTA_APROBADA,
          estadoGeneral: EG.SUSCRITO,
          roles: [],
        });
        [ROLES.ORDENADOR, ROLES.PROVEEDOR, abogado].forEach((rol) => {
          expect(resolverTransicion(id, ultimaFirma, EVENTOS.APROBAR, rol)).toBeNull();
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

  describe('esFirmaDelJefe', () => {
    it('en IDEXUD el paso del jefe en EN_REVISION_JEFE es firmar la minuta (E16)', () => {
      expect(esFirmaDelJefe(I, EI.EN_REVISION_JEFE)).toBe(true);
    });

    it('en Rectoría el paso del jefe es dar el VoBo, no firmar', () => {
      expect(esFirmaDelJefe(R, EI.EN_REVISION_JEFE)).toBe(false);
    });

    it('otros estados, la creación y una unidad sin flujo no son firma del jefe', () => {
      [EI.BORRADOR, EI.EN_REVISION_ABOGADO, EI.APROBADO_ABOGADO, EI.EN_FIRMA_CONTRATISTA, EI.RECHAZADO].forEach((e) =>
        expect(esFirmaDelJefe(I, e)).toBe(false)
      );
      expect(esFirmaDelJefe(I, null)).toBe(false);
      expect(esFirmaDelJefe(9999, EI.EN_REVISION_JEFE)).toBe(false);
    });

    it('la firma de las partes en Rectoría (ordenador, contratista) no cuenta como firma del jefe', () => {
      expect(esFirmaDelJefe(R, EI.EN_FIRMA_ORDENADOR)).toBe(false);
      expect(esFirmaDelJefe(R, EI.EN_FIRMA_CONTRATISTA)).toBe(false);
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

    it('IDEXUD da el turno al abogado (a) tras la revisión del supervisor; Rectoría, a la parte que falta', () => {
      expect(rolEnTurno(I, EI.EN_REVISION_ABOGADO, [ROLES.ABOGADO_IDEXUD])).toBe(
        ROLES.ABOGADO_IDEXUD
      );
      // #456: antes de la firma del ordenador el abogado(a) puede rechazar en FIRMADO_CONTRATISTA.
      expect(rolEnTurno(R, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_RECTORIA])).toBe(
        ROLES.ABOGADO_RECTORIA
      );
      expect(rolEnTurno(R, EI.FIRMADO_CONTRATISTA, [ROLES.ORDENADOR])).toBe(ROLES.ORDENADOR);
      expect(rolEnTurno(R, EI.FIRMADO_ORDENADOR, [ROLES.PROVEEDOR])).toBe(ROLES.PROVEEDOR);
    });

    it('prioriza roles con acción distinta a RECHAZAR en doble rol (#456)', () => {
      expect(
        rolEnTurno(R, EI.EN_REVISION_JEFE, [ROLES.ABOGADO_RECTORIA, ROLES.JEFE_RECTORIA])
      ).toBe(ROLES.JEFE_RECTORIA);
      expect(rolEnTurno(R, EI.EN_REVISION_JEFE, [ROLES.ABOGADO_RECTORIA, 'ADMIN_ARGO'])).toBe(
        ROLES.ABOGADO_RECTORIA
      );
      expect(rolEnTurno(R, EI.MINUTA_APROBADA, Object.values(ROLES))).toBe('');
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

    it('el abogado (a) de IDEXUD envía a revisión del supervisor y declina desde BORRADOR o RECHAZADO (E2, E3, E19, E20)', () => {
      [EI.BORRADOR, EI.RECHAZADO].forEach((estado) =>
        expect(eventosDisponibles(I, estado, [ROLES.ABOGADO_IDEXUD]).sort()).toEqual(
          [EVENTOS.DECLINAR, EVENTOS.ENVIAR_A_SUPERVISOR].sort()
        )
      );
      expect(eventosDisponibles(I, EI.EN_FIRMA_ORDENADOR, [ROLES.ORDENADOR])).toEqual([]);
    });
  });

  describe('pasosDeAprobacion', () => {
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

    it('IDEXUD: las firmas del contratista y del jefe son un solo paso; E9 y E18 los registra el MID', () => {
      const firmaContratista = pasosDeAprobacion(I, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR);
      expect(destinos(firmaContratista)).toEqual([EI.FIRMADO_CONTRATISTA]);
      expect(firmaContratista.map((t) => t.estadoGeneral)).toEqual([EG.SUSCRITO]);
      expect(destinos(pasosDeAprobacion(I, EI.EN_REVISION_JEFE, ROLES.JEFE_IDEXUD))).toEqual([
        EI.FIRMADO_JEFE,
      ]);
    });

    it('no hay pasos para un rol sin turno, otra unidad o un estado final', () => {
      expect(pasosDeAprobacion(R, EI.EN_REVISION_JEFE, ROLES.JEFE_IDEXUD)).toEqual([]);
      expect(pasosDeAprobacion(R, EI.EN_REVISION_JEFE, ROLES.ABOGADO_RECTORIA)).toEqual([]);
      expect(pasosDeAprobacion(R, EI.MINUTA_APROBADA, ROLES.ABOGADO_RECTORIA)).toEqual([]);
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
    ).toEqual([EVENTOS.RECHAZAR]);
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
        maquina.eventosDisponibles(RECTORIA, EI.FIRMADO_CONTRATISTA, Object.values(ROLES), historial).sort()
      ).toEqual([evento, EVENTOS.RECHAZAR].sort());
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

describe('maquina-estados: IDEXUD (matriz v5)', () => {
  const I = UE.IDEXUD;
  const S = ROLES.SUPERVISOR;
  const destinos = (pasos: TransicionEstado[]) => pasos.map((t) => t.destino);
  const generales = (pasos: TransicionEstado[]) => pasos.map((t) => t.estadoGeneral);

  it('E4+E6: el supervisor aprueba la minuta y la envía a firma del contratista en un clic', () => {
    const pasos = pasosDeAprobacion(I, EI.EN_REVISION_SUPERVISOR, S);
    expect(destinos(pasos)).toEqual([EI.APROBADO_SUPERVISOR, EI.EN_FIRMA_CONTRATISTA]);
    expect(generales(pasos)).toEqual([EG.POR_SUSCRIBIR, EG.POR_SUSCRIBIR]);
  });

  it('E7: la firma del contratista pasa a SUSCRITO; la validación del supervisor (E9) la registra el MID', () => {
    const pasos = pasosDeAprobacion(I, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR);
    expect(destinos(pasos)).toEqual([EI.FIRMADO_CONTRATISTA]);
    expect(generales(pasos)).toEqual([EG.SUSCRITO]);
    const e9 = resolverTransicion(I, EI.FIRMADO_CONTRATISTA, EVENTOS.AUTOMATICO);
    const e18 = resolverTransicion(I, EI.FIRMADO_JEFE, EVENTOS.AUTOMATICO);
    expect(e9?.destino).toBe(EI.EN_VALIDACION_FIRMA_SUPERVISOR);
    expect(e18?.destino).toBe(EI.MINUTA_APROBADA);
    expect(registraElServidor(e9!)).toBe(true);
    expect(registraElServidor(e18!)).toBe(true);
  });

  it('E10+E12: el supervisor valida la firma y envía la minuta al abogado (a) en un clic', () => {
    const pasos = pasosDeAprobacion(I, EI.EN_VALIDACION_FIRMA_SUPERVISOR, S);
    expect(destinos(pasos)).toEqual([EI.VALIDADA_SUPERVISOR, EI.EN_REVISION_ABOGADO]);
    expect(generales(pasos)).toEqual([EG.SUSCRITO, EG.SUSCRITO]);
  });

  it('E5 y E11: cada revisión del supervisor tiene su rechazo', () => {
    expect(transicionActiva(I, EI.EN_REVISION_SUPERVISOR, EVENTOS.RECHAZAR, S)).toMatchObject({
      destino: EI.RECHAZADO,
      estadoGeneral: EG.POR_SUSCRIBIR,
    });
    // Firma inválida: vuelve a POR SUSCRIBIR (el MID conserva el número de contrato).
    expect(transicionActiva(I, EI.EN_VALIDACION_FIRMA_SUPERVISOR, EVENTOS.RECHAZAR, S)).toMatchObject({
      destino: EI.EN_FIRMA_CONTRATISTA,
      estadoGeneral: EG.POR_SUSCRIBIR,
    });
  });

  it('E6 y E12: sin el envío encadenado, el supervisor completa el envío desde su aprobación', () => {
    expect(destinos(pasosDeAprobacion(I, EI.APROBADO_SUPERVISOR, S))).toEqual([EI.EN_FIRMA_CONTRATISTA]);
    expect(destinos(pasosDeAprobacion(I, EI.VALIDADA_SUPERVISOR, S))).toEqual([EI.EN_REVISION_ABOGADO]);
  });

  it('E8: el contratista rechaza a RECHAZADO; E20: abogado (a) y contratista pueden declinar desde RECHAZADO', () => {
    expect(
      transicionActiva(I, EI.EN_FIRMA_CONTRATISTA, EVENTOS.RECHAZAR, ROLES.PROVEEDOR)
    ).toMatchObject({ destino: EI.RECHAZADO, estadoGeneral: EG.POR_SUSCRIBIR });
    [ROLES.ABOGADO_IDEXUD, ROLES.PROVEEDOR].forEach((rol) =>
      expect(transicionActiva(I, EI.RECHAZADO, EVENTOS.DECLINAR, rol)?.destino).toBe(EI.DECLINADO)
    );
    expect(transicionActiva(I, EI.BORRADOR, EVENTOS.DECLINAR, ROLES.PROVEEDOR)).toBeNull();
    expect(transicionActiva(UE.RECTORIA, EI.RECHAZADO, EVENTOS.DECLINAR, ROLES.PROVEEDOR)).toBeNull();
  });

  it('E13+E15: el abogado (a) aprueba y envía al jefe; E14: devuelve a la validación del supervisor', () => {
    expect(destinos(pasosDeAprobacion(I, EI.EN_REVISION_ABOGADO, ROLES.ABOGADO_IDEXUD))).toEqual([
      EI.APROBADO_ABOGADO,
      EI.EN_REVISION_JEFE,
    ]);
    expect(
      transicionActiva(I, EI.EN_REVISION_ABOGADO, EVENTOS.RECHAZAR, ROLES.ABOGADO_IDEXUD)
    ).toMatchObject({ destino: EI.EN_VALIDACION_FIRMA_SUPERVISOR, estadoGeneral: EG.SUSCRITO });
  });

  it('E17: el rechazo del jefe va a RECHAZADO en POR SUSCRIBIR y el abogado (a) reenvía al supervisor (E19)', () => {
    expect(transicionActiva(I, EI.EN_REVISION_JEFE, EVENTOS.RECHAZAR, ROLES.JEFE_IDEXUD)).toMatchObject({
      destino: EI.RECHAZADO,
      estadoGeneral: EG.POR_SUSCRIBIR,
    });
    expect(
      transicionActiva(I, EI.RECHAZADO, EVENTOS.ENVIAR_A_SUPERVISOR, ROLES.ABOGADO_IDEXUD)?.destino
    ).toBe(EI.EN_REVISION_SUPERVISOR);
  });

  it('el supervisor solo actúa en sus revisiones y en sus aprobaciones', () => {
    [
      EI.EN_REVISION_SUPERVISOR,
      EI.APROBADO_SUPERVISOR,
      EI.EN_VALIDACION_FIRMA_SUPERVISOR,
      EI.VALIDADA_SUPERVISOR,
    ].forEach((estado) => expect(rolEnTurno(I, estado, [S])).toBe(S));
    expect(rolEnTurno(I, EI.EN_FIRMA_CONTRATISTA, [S])).toBe('');
    expect(rolEnTurno(UE.RECTORIA, EI.EN_REVISION_JEFE, [S])).toBe('');
  });
});
