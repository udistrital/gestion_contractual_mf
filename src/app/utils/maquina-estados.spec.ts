// Simula los ids de los estados nuevos de IDEXUD: va antes de cargar la máquina de estados.
import 'src/app/testing/estados-idexud-simulados';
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
    filas: 16,
    abogado: ROLES.ABOGADO_RECTORIA,
    ultimaFirma: EI.FIRMADO_CONTRATISTA,
  },
  {
    nombre: 'IDEXUD',
    id: UE.IDEXUD,
    filas: 16,
    abogado: ROLES.ABOGADO_IDEXUD,
    ultimaFirma: EI.FIRMADO_CONTRATISTA,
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
        const soloIdexud = [
          'EN_REVISION_PROYECTO',
          'APROBADO_PROYECTO',
          'EN_REVISION_ABOGADO',
          'AJUSTE_DOCUMENTOS',
          'EN_REVISION_FINANCIERA',
        ];
        const soloRectoria = ['EN_FIRMA_ORDENADOR', 'FIRMADO_ORDENADOR', 'AJUSTE_CONTRATISTA', 'SIN_APROBACION_JEFE'];
        // EN_REVISION_ORDENADOR y REVISADO_ORDENADOR ya no los usa ninguna unidad (matriz IDEXUD E1–E18).
        const sinUso = ['EN_REVISION_ORDENADOR', 'REVISADO_ORDENADOR'];
        const noAplican = [...sinUso, ...(id === UE.IDEXUD ? soloRectoria : soloIdexud)];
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
    UNIDADES.filter(({ id }) => id === UE.RECTORIA).forEach(({ nombre, id, abogado, ultimaFirma }) => {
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

  describe('IDEXUD (matriz E1–E18)', () => {
    const I = UE.IDEXUD;

    it('si el contratista no está de acuerdo con lo pactado, el contrato pasa a DECLINADO (E8)', () => {
      expect(resolverTransicion(I, EI.EN_FIRMA_CONTRATISTA, EVENTOS.RECHAZAR, ROLES.PROVEEDOR)).toMatchObject({
        destino: EI.DECLINADO,
        estadoGeneral: EG.DECLINADO,
      });
    });

    it('la firma de las partes termina con el jefe: FIRMAS_COMPLETAS solo desde APROBADO_JEFE (E17)', () => {
      const hacia = TRANSICIONES[I].filter((t) => t.destino === EI.FIRMAS_COMPLETAS);
      expect(hacia).toHaveLength(1);
      expect(hacia[0]).toMatchObject({ origen: [EI.APROBADO_JEFE], roles: [ROLES.JEFE_IDEXUD] });
    });

    it('el abogado(a) pide ajuste de documentos (E10) y el Responsable del proyecto lo reenvía (E11)', () => {
      expect(
        resolverTransicion(I, EI.EN_REVISION_ABOGADO, EVENTOS.SOLICITAR_AJUSTE, ROLES.ABOGADO_IDEXUD)
      ).toMatchObject({ destino: EI.AJUSTE_DOCUMENTOS, estadoGeneral: EG.POR_SUSCRIBIR });
      expect(
        resolverTransicion(I, EI.AJUSTE_DOCUMENTOS, EVENTOS.ENVIAR_A_ABOGADO, ROLES.RESPONSABLE_PROYECTO_IDEXUD)
      ).toMatchObject({ destino: EI.EN_REVISION_ABOGADO, estadoGeneral: EG.SUSCRITO });
    });

    it('si los documentos no son correctos, el jefe devuelve a revisión del abogado(a) (E16)', () => {
      expect(resolverTransicion(I, EI.EN_REVISION_JEFE, EVENTOS.RECHAZAR, ROLES.JEFE_IDEXUD)).toMatchObject({
        destino: EI.EN_REVISION_ABOGADO,
        estadoGeneral: EG.SUSCRITO,
      });
    });
  });

  it('no permite declinar desde estados distintos de BORRADOR y RECHAZADO (en IDEXUD, solo RECHAZADO)', () => {
    UNIDADES.forEach(({ id }) => {
      const abogado = id === UE.RECTORIA ? ROLES.ABOGADO_RECTORIA : ROLES.ABOGADO_IDEXUD;
      expect(resolverTransicion(id, EI.EN_REVISION_JEFE, EVENTOS.DECLINAR, abogado)).toBeNull();
      expect(resolverTransicion(id, EI.BORRADOR, EVENTOS.DECLINAR, abogado)?.destino).toBe(
        id === UE.RECTORIA ? EI.DECLINADO : undefined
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

    it('da el turno al abogado (a) de la unidad tras la última firma', () => {
      expect(rolEnTurno(R, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_RECTORIA])).toBe(
        ROLES.ABOGADO_RECTORIA
      );
      expect(rolEnTurno(I, EI.EN_REVISION_ABOGADO, [ROLES.ABOGADO_IDEXUD])).toBe(
        ROLES.ABOGADO_IDEXUD
      );
      // En IDEXUD, tras la firma del contratista sigue el Responsable del proyecto (E9).
      expect(
        rolEnTurno(I, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_IDEXUD, ROLES.RESPONSABLE_PROYECTO_IDEXUD])
      ).toBe(ROLES.RESPONSABLE_PROYECTO_IDEXUD);
      expect(rolEnTurno(R, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_IDEXUD])).toBe('');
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

    it('el abogado (a) de IDEXUD envía a revisión del proyecto y solo declina desde RECHAZADO', () => {
      expect(eventosDisponibles(I, EI.BORRADOR, [ROLES.ABOGADO_IDEXUD])).toEqual([
        EVENTOS.ENVIAR_A_PROYECTO,
      ]);
      expect(eventosDisponibles(I, EI.RECHAZADO, [ROLES.ABOGADO_IDEXUD]).sort()).toEqual(
        [EVENTOS.ENVIAR_A_PROYECTO, EVENTOS.DECLINAR].sort()
      );
    });
  });

  describe('pasosDeAprobacion', () => {
    it('Rectoría: aprobar del jefe pasa por APROBADO_JEFE a EN_FIRMA_ORDENADOR', () => {
      const pasos = pasosDeAprobacion(R, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA);
      expect(destinos(pasos)).toEqual([EI.APROBADO_JEFE, EI.EN_FIRMA_ORDENADOR]);
      expect(pasos.map((t) => t.estadoGeneral)).toEqual([EG.POR_SUSCRIBIR, EG.SUSCRITO]);
    });

    it('Rectoría: la firma del ordenador envía al contratista', () => {
      expect(
        destinos(pasosDeAprobacion(R, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR))
      ).toEqual([EI.FIRMADO_ORDENADOR, EI.EN_FIRMA_CONTRATISTA]);
    });

    it('Rectoría: la firma del contratista se detiene en FIRMADO_CONTRATISTA', () => {
      expect(destinos(pasosDeAprobacion(R, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR))).toEqual([
        EI.FIRMADO_CONTRATISTA,
      ]);
    });

    it('Rectoría: el «No» del abogado (a) registra FIRMAS_COMPLETAS', () => {
      expect(
        destinos(pasosDeAprobacion(R, EI.FIRMADO_CONTRATISTA, ROLES.ABOGADO_RECTORIA))
      ).toEqual([EI.FIRMAS_COMPLETAS]);
    });

    it('IDEXUD: cada actor registra un solo paso, sin encadenar (E4, E6, E7, E9, E11, E13, E14, E15, E17)', () => {
      const RP = ROLES.RESPONSABLE_PROYECTO_IDEXUD;
      const pasos: Array<[number, string, number, number]> = [
        [EI.EN_REVISION_PROYECTO, RP, EI.APROBADO_PROYECTO, EG.POR_SUSCRIBIR],
        [EI.APROBADO_PROYECTO, RP, EI.EN_FIRMA_CONTRATISTA, EG.POR_SUSCRIBIR],
        [EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR, EI.FIRMADO_CONTRATISTA, EG.POR_SUSCRIBIR],
        [EI.FIRMADO_CONTRATISTA, RP, EI.EN_REVISION_ABOGADO, EG.SUSCRITO],
        [EI.AJUSTE_DOCUMENTOS, RP, EI.EN_REVISION_ABOGADO, EG.SUSCRITO],
        [EI.EN_REVISION_ABOGADO, ROLES.ABOGADO_IDEXUD, EI.EN_REVISION_FINANCIERA, EG.SUSCRITO],
        [EI.EN_REVISION_FINANCIERA, ROLES.FINANCIERA_IDEXUD, EI.EN_REVISION_JEFE, EG.SUSCRITO],
        [EI.EN_REVISION_JEFE, ROLES.JEFE_IDEXUD, EI.APROBADO_JEFE, EG.SUSCRITO],
        [EI.APROBADO_JEFE, ROLES.JEFE_IDEXUD, EI.FIRMAS_COMPLETAS, EG.SUSCRITO],
      ];
      pasos.forEach(([origen, rol, destino, general]) => {
        const resultado = pasosDeAprobacion(I, origen, rol);
        expect(destinos(resultado)).toEqual([destino]);
        expect(resultado[0].estadoGeneral).toBe(general);
      });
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
      expect(eventosDisponibles(R, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_RECTORIA])).toEqual([
        EVENTOS.APROBAR,
      ]);
      expect(
        transicionActiva(R, EI.FIRMADO_CONTRATISTA, EVENTOS.SOLICITAR_AJUSTE, ROLES.ABOGADO_RECTORIA)
      ).toBeNull();
      expect(
        transicionActiva(I, EI.FIRMADO_ORDENADOR, EVENTOS.SOLICITAR_AJUSTE, ROLES.ABOGADO_IDEXUD)
      ).toBeNull();
    });
  });

  // Mientras Parámetros no cree SIN_APROBACION_JEFE (id 0), el jefe no puede continuar sin aprobación.
  (EI.SIN_APROBACION_JEFE === 0 ? describe : describe.skip)('SIN_APROBACION_JEFE sin id (#437)', () => {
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

describe('maquina-estados: sin aprobación del jefe en Rectoría, C15/C16 (#437), con el id de Parámetros', () => {
  const ID_SIN_APROBACION = 99998;
  let maquina: typeof import('./maquina-estados');

  beforeAll(() => {
    // Copia aislada de los módulos: el id se asigna solo en ella, antes de cargar la tabla.
    jest.isolateModules(() => {
      jest.requireActual<typeof import('src/environments/environment')>(
        'src/environments/environment'
      ).environment.ESTADOS_INTERNOS.SIN_APROBACION_JEFE = ID_SIN_APROBACION;
      maquina = jest.requireActual<typeof import('./maquina-estados')>('./maquina-estados');
    });
  });

  it('el jefe de Rectoría puede continuar sin aprobación desde EN_REVISION_JEFE', () => {
    expect(
      maquina.eventosDisponibles(UE.RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA])
    ).toContain(EVENTOS.CONTINUAR_SIN_APROBACION);
  });

  it('C15 registra SIN_APROBACION_JEFE (no APROBADO_JEFE) y C16 continúa a EN_FIRMA_ORDENADOR', () => {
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
    expect(c16).toMatchObject({ destino: EI.EN_FIRMA_ORDENADOR, estadoGeneral: EG.SUSCRITO });
  });

  it('solo el jefe de Rectoría, solo desde EN_REVISION_JEFE y no en IDEXUD', () => {
    const { RECTORIA, IDEXUD } = UE;
    const evento = EVENTOS.CONTINUAR_SIN_APROBACION;
    expect(maquina.transicionActiva(RECTORIA, EI.EN_REVISION_JEFE, evento, ROLES.ABOGADO_RECTORIA)).toBeNull();
    expect(maquina.transicionActiva(RECTORIA, EI.EN_REVISION_JEFE, evento, ROLES.JEFE_IDEXUD)).toBeNull();
    expect(maquina.transicionActiva(RECTORIA, EI.BORRADOR, evento, ROLES.JEFE_RECTORIA)).toBeNull();
    expect(maquina.transicionActiva(IDEXUD, EI.EN_REVISION_JEFE, evento, ROLES.JEFE_IDEXUD)).toBeNull();
  });

  it('la aprobación del jefe (individual y masiva) no cambia: sigue por APROBADO_JEFE', () => {
    expect(
      maquina
        .pasosDeAprobacion(UE.RECTORIA, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA)
        .map((t) => t.destino)
    ).toEqual([EI.APROBADO_JEFE, EI.EN_FIRMA_ORDENADOR]);
  });
});
