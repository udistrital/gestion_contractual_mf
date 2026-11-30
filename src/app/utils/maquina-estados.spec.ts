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
} from './maquina-estados';

const { ESTADOS_INTERNOS: EI, ESTADOS_GENERALES: EG, UNIDADES_EJECUTORAS: UE } = environment;

const UNIDADES = [
  {
    nombre: 'Rectoría',
    id: UE.RECTORIA,
    filas: 14,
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
        const soloIdexud = [EI.EN_REVISION_ORDENADOR, EI.REVISADO_ORDENADOR];
        const esperados = Object.values(EI).filter(
          (estado) => id === UE.IDEXUD || !soloIdexud.includes(estado)
        );
        expect([...usados].sort()).toEqual([...esperados].sort());
      });
    });
  });

  describe('revisión del contrato firmado por el abogado (a)', () => {
    UNIDADES.forEach(({ nombre, id, abogado, ultimaFirma }) => {
      it(`${nombre}: solo el «No» del abogado (a) tras la última firma registra FIRMAS_COMPLETAS`, () => {
        const hacia = TRANSICIONES[id].filter((t) => t.destino === EI.FIRMAS_COMPLETAS);
        expect(hacia).toHaveLength(1);
        expect(hacia[0]).toMatchObject({
          origen: [ultimaFirma],
          evento: EVENTOS.APROBAR,
          roles: [abogado],
        });
      });

      it(`${nombre}: el «Sí» del abogado (a) pasa por EN_AJUSTE_CONTRATISTA y vuelve a la firma del contratista`, () => {
        const ajuste = resolverTransicion(id, ultimaFirma, EVENTOS.SOLICITAR_AJUSTE, abogado);
        expect(ajuste).toMatchObject({
          destino: EI.EN_AJUSTE_CONTRATISTA,
          estadoGeneral: EG.SUSCRITO,
        });
        expect(
          resolverTransicion(id, EI.EN_AJUSTE_CONTRATISTA, EVENTOS.ENVIAR_A_CONTRATISTA, abogado)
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

  describe('rolEnTurno', () => {
    it('devuelve el rol del usuario que actúa en el estado según la unidad', () => {
      expect(rolEnTurno(UE.RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA])).toBe(
        ROLES.JEFE_RECTORIA
      );
      expect(rolEnTurno(UE.IDEXUD, EI.EN_REVISION_ORDENADOR, [ROLES.ORDENADOR])).toBe(
        ROLES.ORDENADOR
      );
      expect(rolEnTurno(UE.RECTORIA, null, ['OTRO', ROLES.ABOGADO_RECTORIA])).toBe(
        ROLES.ABOGADO_RECTORIA
      );
    });

    it('el abogado (a) de cada unidad actúa en su última firma y no en la de la otra', () => {
      expect(rolEnTurno(UE.RECTORIA, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_RECTORIA])).toBe(
        ROLES.ABOGADO_RECTORIA
      );
      expect(rolEnTurno(UE.IDEXUD, EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_IDEXUD])).toBe(
        ROLES.ABOGADO_IDEXUD
      );
      expect(rolEnTurno(UE.RECTORIA, EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_RECTORIA])).toBe('');
    });

    it('no da rol a un usuario de la otra unidad ejecutora', () => {
      expect(rolEnTurno(UE.IDEXUD, EI.BORRADOR, [ROLES.ABOGADO_RECTORIA])).toBe('');
      expect(rolEnTurno(UE.IDEXUD, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA])).toBe('');
    });

    it('acepta CONTRATISTA igual que PROVEEDOR en la firma del contratista', () => {
      UNIDADES.forEach(({ id }) => {
        expect(rolEnTurno(id, EI.EN_FIRMA_CONTRATISTA, [ROLES.CONTRATISTA])).toBe(
          ROLES.CONTRATISTA
        );
        expect(rolEnTurno(id, EI.EN_FIRMA_CONTRATISTA, [ROLES.PROVEEDOR])).toBe(ROLES.PROVEEDOR);
      });
    });

    it('no da rol con un estado sin id, con una unidad desconocida ni en estados finales', () => {
      UNIDADES.forEach(({ id, abogado }) => {
        expect(rolEnTurno(id, 0, [abogado])).toBe('');
        expect(rolEnTurno(id, EI.FIRMAS_COMPLETAS, [abogado])).toBe('');
        expect(rolEnTurno(id, EI.DECLINADO, [abogado])).toBe('');
      });
      expect(rolEnTurno(0, EI.BORRADOR, [ROLES.ABOGADO_RECTORIA])).toBe('');
    });
  });

  describe('eventosDisponibles', () => {
    it('el abogado (a) de la unidad puede enviar y declinar en BORRADOR y RECHAZADO', () => {
      UNIDADES.forEach(({ id, abogado }) => {
        [EI.BORRADOR, EI.RECHAZADO].forEach((estado) => {
          expect(eventosDisponibles(id, estado, [abogado])).toEqual([
            EVENTOS.ENVIAR_A_JEFE,
            EVENTOS.DECLINAR,
          ]);
        });
      });
    });

    it('no ofrece eventos a un usuario de la otra unidad ejecutora', () => {
      expect(eventosDisponibles(UE.IDEXUD, EI.BORRADOR, [ROLES.ABOGADO_RECTORIA])).toEqual([]);
      expect(eventosDisponibles(UE.RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_IDEXUD])).toEqual(
        []
      );
    });

    it('en la última firma ofrece solo el «No» del abogado (a), sin el ajuste pendiente de id', () => {
      UNIDADES.forEach(({ id, abogado, ultimaFirma }) => {
        expect(eventosDisponibles(id, ultimaFirma, [abogado])).toEqual([EVENTOS.APROBAR]);
      });
    });

    it('no incluye los pasos automáticos', () => {
      TODOS_LOS_ESTADOS.forEach((estado) => {
        expect(eventosDisponibles(UE.IDEXUD, estado, TODOS_LOS_ROLES)).not.toContain(
          EVENTOS.AUTOMATICO
        );
      });
    });
  });

  describe('pasosDeAprobacion', () => {
    const destinos = (unidad: number, origen: number, rol: string) =>
      pasosDeAprobacion(unidad, origen, rol).map((t) => t.destino);

    it('Rectoría: encadena las filas del mismo actor y se detiene en la última firma', () => {
      expect(destinos(UE.RECTORIA, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA)).toEqual([
        EI.APROBADO_JEFE,
        EI.EN_FIRMA_ORDENADOR,
      ]);
      expect(destinos(UE.RECTORIA, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR)).toEqual([
        EI.FIRMADO_ORDENADOR,
        EI.EN_FIRMA_CONTRATISTA,
      ]);
      expect(destinos(UE.RECTORIA, EI.EN_FIRMA_CONTRATISTA, ROLES.PROVEEDOR)).toEqual([
        EI.FIRMADO_CONTRATISTA,
      ]);
      expect(destinos(UE.RECTORIA, EI.FIRMADO_CONTRATISTA, ROLES.ABOGADO_RECTORIA)).toEqual([
        EI.FIRMAS_COMPLETAS,
      ]);
    });

    it('IDEXUD: encadena las filas del mismo actor o sin actor y se detiene en la última firma', () => {
      expect(destinos(UE.IDEXUD, EI.EN_REVISION_JEFE, ROLES.JEFE_IDEXUD)).toEqual([
        EI.APROBADO_JEFE,
        EI.EN_REVISION_ORDENADOR,
      ]);
      expect(destinos(UE.IDEXUD, EI.EN_REVISION_ORDENADOR, ROLES.ORDENADOR)).toEqual([
        EI.REVISADO_ORDENADOR,
        EI.EN_FIRMA_CONTRATISTA,
      ]);
      expect(destinos(UE.IDEXUD, EI.EN_FIRMA_CONTRATISTA, ROLES.CONTRATISTA)).toEqual([
        EI.FIRMADO_CONTRATISTA,
        EI.EN_FIRMA_ORDENADOR,
      ]);
      expect(destinos(UE.IDEXUD, EI.EN_FIRMA_ORDENADOR, ROLES.ORDENADOR)).toEqual([
        EI.FIRMADO_ORDENADOR,
      ]);
      expect(destinos(UE.IDEXUD, EI.FIRMADO_ORDENADOR, ROLES.ABOGADO_IDEXUD)).toEqual([
        EI.FIRMAS_COMPLETAS,
      ]);
    });

    it('cada paso trae el estado general de su fila', () => {
      const [aprobado, enFirma] = pasosDeAprobacion(
        UE.RECTORIA,
        EI.EN_REVISION_JEFE,
        ROLES.JEFE_RECTORIA
      );
      expect(aprobado.estadoGeneral).toBe(EG.POR_SUSCRIBIR);
      expect(enFirma.estadoGeneral).toBe(EG.SUSCRITO);
    });

    it('no aprueba con un rol de otro actor o de la otra unidad, ni en estados finales', () => {
      expect(pasosDeAprobacion(UE.IDEXUD, EI.EN_REVISION_JEFE, ROLES.JEFE_RECTORIA)).toEqual([]);
      expect(pasosDeAprobacion(UE.RECTORIA, EI.EN_FIRMA_ORDENADOR, ROLES.PROVEEDOR)).toEqual([]);
      UNIDADES.forEach(({ id, abogado }) => {
        expect(pasosDeAprobacion(id, EI.FIRMAS_COMPLETAS, abogado)).toEqual([]);
        expect(pasosDeAprobacion(id, EI.BORRADOR, abogado)).toEqual([]);
        expect(pasosDeAprobacion(id, 0, abogado)).toEqual([]);
      });
    });
  });
});
