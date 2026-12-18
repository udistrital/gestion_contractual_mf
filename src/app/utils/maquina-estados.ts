import { environment } from 'src/environments/environment';

/**
 * Máquina de estados del flujo de aprobación de minuta.
 *
 * Cada fila reproduce una fila de las matrices validadas de la documentación
 * (Rectoría, IDEXUD). En Rectoría la máquina termina en MINUTA_APROBADA, que el MID registra
 * sin actor cuando firman las dos partes (C17); en IDEXUD, en FIRMAS_COMPLETAS, cuando el
 * abogado (a) revisa el contrato firmado por las partes y no requiere modificación.
 * El tramo posterior (registro de la póliza y acta de aprobación) no se incluye.
 * Una transición que no figura en la tabla no está permitida.
 */

const { ESTADOS_INTERNOS: EI, ESTADOS_GENERALES: EG, UNIDADES_EJECUTORAS: UE } = environment;

export const ROLES = {
  ABOGADO_RECTORIA: 'ABOGADO_CONTRATACION_RECTOR',
  JEFE_RECTORIA: 'JEFE_CONTRATACION_RECTOR',
  ABOGADO_IDEXUD: 'ABOGADO_CONTRATACION_IDEXUD',
  JEFE_IDEXUD: 'JEFE_CONTRATACION_IDEXUD',
  ORDENADOR: 'ORDENADOR_DEL_GASTO',
  PROVEEDOR: 'PROVEEDOR',
} as const;

export const EVENTOS = {
  REGISTRAR: 'registrar',
  ENVIAR_A_JEFE: 'enviar-a-jefe',
  DECLINAR: 'declinar',
  APROBAR: 'aprobar',
  RECHAZAR: 'rechazar',
  ENVIAR_A_ORDENADOR: 'enviar-a-ordenador',
  REVISAR: 'revisar',
  FIRMAR: 'firmar',
  ENVIAR_A_CONTRATISTA: 'enviar-a-contratista',
  /** «Sí» del abogado (a) a «¿Requiere alguna modificación?» sobre el contrato firmado. */
  SOLICITAR_AJUSTE: 'solicitar-ajuste',
  /** El jefe no da su visto bueno, pero el contrato continúa (Rectoría). */
  CONTINUAR_SIN_APROBACION: 'continuar-sin-aprobacion',
  /** Rectoría: la parte que toma el contrato para firmarlo lo bloquea para la otra (C9, C10, C15, C16). */
  TOMAR_PARA_FIRMA: 'tomar-para-firma',
  /** Paso sin actividad ni actor en el diagrama. */
  AUTOMATICO: 'automatico',
} as const;

export type Evento = (typeof EVENTOS)[keyof typeof EVENTOS];

export interface TransicionEstado {
  /** Estados internos de origen; `null` cuando la transición crea el contrato. */
  origen: Array<number | null>;
  evento: Evento;
  /** Actividad del diagrama BPMN tal como aparece en la matriz. */
  actividad: string;
  /** Roles autorizados. Vacío cuando no hay actor (evento automático). */
  roles: string[];
  destino: number;
  /** Estado general resultante. */
  estadoGeneral: number;
  /** Decisiones pendientes de la documentación que afectan a esta fila. */
  pendiente?: string[];
  /**
   * Condición sobre las firmas de la ronda (ver `firmasDeLaRonda`): `pendiente` si la otra
   * parte aún no firma (C15, C16) y `completas` si ya firmaron las dos (C17).
   */
  firmas?: 'pendiente' | 'completas';
}

const BORRADOR_O_RECHAZADO = [EI.BORRADOR, EI.RECHAZADO];

const TRANSICIONES_RECTORIA: TransicionEstado[] = [
  {
    origen: [null],
    evento: EVENTOS.REGISTRAR,
    actividad: 'Registrar Contrato por Abogado (a)',
    roles: [ROLES.ABOGADO_RECTORIA],
    destino: EI.BORRADOR,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: BORRADOR_O_RECHAZADO,
    evento: EVENTOS.ENVIAR_A_JEFE,
    actividad: 'Contrato Registrado, Enviar Aprobación Jefe Oficina',
    roles: [ROLES.ABOGADO_RECTORIA],
    destino: EI.EN_REVISION_JEFE,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: BORRADOR_O_RECHAZADO,
    evento: EVENTOS.DECLINAR,
    actividad: 'Declinar Contrato',
    roles: [ROLES.ABOGADO_RECTORIA],
    destino: EI.DECLINADO,
    estadoGeneral: EG.DECLINADO,
  },
  {
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.APROBAR,
    actividad: 'Revisar y Aprobar Contrato y documentos',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.APROBADO_JEFE,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisar y Aprobar Contrato y documentos',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    // C7: el contrato queda disponible para la firma de las dos partes.
    origen: [EI.APROBADO_JEFE],
    evento: EVENTOS.ENVIAR_A_ORDENADOR,
    actividad: 'Enviar Contrato a firma de Ordenador del Gasto y Contratista',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.EN_REVISION_CONTRAPARTES,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P9'],
  },
  {
    // C6: el jefe no da su visto bueno, pero el contrato continúa.
    // No es una aprobación: no pasa por APROBADO_JEFE.
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.CONTINUAR_SIN_APROBACION,
    actividad: 'Continuar sin aprobación del Jefe Oficina',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.ENVIADO_SIN_APROBACION,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    // C8: se encadena a C6 en el mismo clic, igual que C7 tras la aprobación.
    origen: [EI.ENVIADO_SIN_APROBACION],
    evento: EVENTOS.ENVIAR_A_ORDENADOR,
    actividad: 'Enviar Contrato a firma de Ordenador del Gasto y Contratista',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.EN_REVISION_CONTRAPARTES,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // C9: el ordenador toma el contrato antes que el contratista.
    origen: [EI.EN_REVISION_CONTRAPARTES],
    evento: EVENTOS.TOMAR_PARA_FIRMA,
    actividad: 'Tomar el contrato para firma',
    roles: [ROLES.ORDENADOR],
    destino: EI.EN_FIRMA_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // C10: el contratista toma el contrato antes que el ordenador.
    origen: [EI.EN_REVISION_CONTRAPARTES],
    evento: EVENTOS.TOMAR_PARA_FIRMA,
    actividad: 'Tomar el contrato para firma',
    roles: [ROLES.PROVEEDOR],
    destino: EI.EN_FIRMA_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_FIRMA_ORDENADOR],
    evento: EVENTOS.FIRMAR,
    actividad: 'Revisar Contrato · Firmar Contrato por Ordenador del Gasto',
    roles: [ROLES.ORDENADOR],
    destino: EI.FIRMADO_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_FIRMA_ORDENADOR],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisar Contrato',
    roles: [ROLES.ORDENADOR],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.EN_FIRMA_CONTRATISTA],
    evento: EVENTOS.FIRMAR,
    actividad: 'Revisar Contrato · Firmar Contrato y adjuntar póliza',
    roles: [ROLES.PROVEEDOR],
    destino: EI.FIRMADO_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_FIRMA_CONTRATISTA],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisar Contrato',
    roles: [ROLES.PROVEEDOR],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    // C15: firmó primero el ordenador; el contratista toma el contrato para su firma.
    origen: [EI.FIRMADO_ORDENADOR],
    evento: EVENTOS.TOMAR_PARA_FIRMA,
    actividad: 'Tomar el contrato para firma (falta la firma del contratista)',
    roles: [ROLES.PROVEEDOR],
    destino: EI.EN_FIRMA_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
    firmas: 'pendiente',
  },
  {
    // C16: firmó primero el contratista; el ordenador toma el contrato para su firma.
    origen: [EI.FIRMADO_CONTRATISTA],
    evento: EVENTOS.TOMAR_PARA_FIRMA,
    actividad: 'Tomar el contrato para firma (falta la firma del ordenador)',
    roles: [ROLES.ORDENADOR],
    destino: EI.EN_FIRMA_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
    firmas: 'pendiente',
  },
  {
    // C17: sin actor; el MID la registra en la misma solicitud de la segunda firma (C11 o C13).
    origen: [EI.FIRMADO_ORDENADOR, EI.FIRMADO_CONTRATISTA],
    evento: EVENTOS.AUTOMATICO,
    actividad: 'Ambas firmas completas',
    roles: [],
    destino: EI.MINUTA_APROBADA,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P1'],
    firmas: 'completas',
  },
];

const TRANSICIONES_IDEXUD: TransicionEstado[] = [
  {
    origen: [null],
    evento: EVENTOS.REGISTRAR,
    actividad: 'Registrar Contrato por Abogado (a)',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.BORRADOR,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: BORRADOR_O_RECHAZADO,
    evento: EVENTOS.ENVIAR_A_JEFE,
    actividad: 'Contrato Registrado, Enviar Aprobación Jefe Oficina',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.EN_REVISION_JEFE,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: BORRADOR_O_RECHAZADO,
    evento: EVENTOS.DECLINAR,
    actividad: 'Declinar Contrato',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.DECLINADO,
    estadoGeneral: EG.DECLINADO,
  },
  {
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.APROBAR,
    actividad: 'Revisar y Aprobar Contrato y documentos',
    roles: [ROLES.JEFE_IDEXUD],
    destino: EI.APROBADO_JEFE,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisar y Aprobar Contrato y documentos',
    roles: [ROLES.JEFE_IDEXUD],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.APROBADO_JEFE],
    evento: EVENTOS.ENVIAR_A_ORDENADOR,
    actividad: 'Enviar Contrato a Ordenador del Gasto',
    roles: [ROLES.JEFE_IDEXUD],
    destino: EI.EN_REVISION_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P9'],
  },
  {
    // REVISADO_ORDENADOR (6822) es APROBADO_ORDENADOR en la matriz y los diagramas.
    origen: [EI.EN_REVISION_ORDENADOR],
    evento: EVENTOS.REVISAR,
    actividad: 'Revisar Contrato',
    roles: [ROLES.ORDENADOR],
    destino: EI.REVISADO_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_REVISION_ORDENADOR],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisar Contrato',
    roles: [ROLES.ORDENADOR],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.REVISADO_ORDENADOR],
    evento: EVENTOS.ENVIAR_A_CONTRATISTA,
    actividad: 'Enviar a Contratista',
    roles: [ROLES.ORDENADOR],
    destino: EI.EN_FIRMA_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_FIRMA_CONTRATISTA],
    evento: EVENTOS.FIRMAR,
    actividad: 'Revisar Contrato · Firmar Contrato y adjuntar póliza',
    roles: [ROLES.PROVEEDOR],
    destino: EI.FIRMADO_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_FIRMA_CONTRATISTA],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisar Contrato',
    roles: [ROLES.PROVEEDOR],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.FIRMADO_CONTRATISTA],
    evento: EVENTOS.AUTOMATICO,
    actividad: 'Sin actividad intermedia en el diagrama',
    roles: [],
    destino: EI.EN_FIRMA_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // Sin compuerta en el diagrama: no hay transición de rechazo desde EN_FIRMA_ORDENADOR.
    origen: [EI.EN_FIRMA_ORDENADOR],
    evento: EVENTOS.FIRMAR,
    actividad: 'Firmar y Enviar a Abogado (a)',
    roles: [ROLES.ORDENADOR],
    destino: EI.FIRMADO_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.FIRMADO_ORDENADOR],
    evento: EVENTOS.SOLICITAR_AJUSTE,
    actividad: 'Revisar Contrato Firmado por las partes y póliza',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.AJUSTE_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P12'],
  },
  {
    origen: [EI.FIRMADO_ORDENADOR],
    evento: EVENTOS.APROBAR,
    actividad: 'Revisar Contrato Firmado por las partes y póliza',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.FIRMAS_COMPLETAS,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // Actor por definir en la matriz: se restringe al abogado (a) que solicitó el ajuste.
    // Al volver a EN_FIRMA_CONTRATISTA, el ordenador del gasto firma de nuevo.
    origen: [EI.AJUSTE_CONTRATISTA],
    evento: EVENTOS.ENVIAR_A_CONTRATISTA,
    actividad: 'Sin actividad definida en el diagrama',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.EN_FIRMA_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P12'],
  },
];

export const TRANSICIONES: { [unidadEjecutora: number]: TransicionEstado[] } = {
  [UE.RECTORIA]: TRANSICIONES_RECTORIA,
  [UE.IDEXUD]: TRANSICIONES_IDEXUD,
};

/**
 * Devuelve la transición permitida para la unidad ejecutora, el estado interno actual
 * (`null` si el contrato aún no existe), el evento y el rol. Devuelve `null` si no figura
 * en la tabla: en ese caso la transición no está permitida y no debe modificar el estado.
 */
export function resolverTransicion(
  unidadEjecutora: number,
  origen: number | null,
  evento: Evento,
  rol?: string
): TransicionEstado | null {
  const transiciones = TRANSICIONES[unidadEjecutora] ?? [];
  return (
    transiciones.find(
      (t) =>
        t.evento === evento &&
        t.origen.includes(origen) &&
        (t.roles.length === 0 || (rol !== undefined && t.roles.includes(rol)))
    ) ?? null
  );
}

/**
 * Fila que registra el MID y no el MF: el paso automático que depende de que la ronda tenga
 * las dos firmas (C17 de Rectoría, → MINUTA_APROBADA). El MID la registra en la misma
 * solicitud de la segunda firma y rechaza que un cliente la envíe.
 */
export function registraElServidor(t: TransicionEstado): boolean {
  return t.evento === EVENTOS.AUTOMATICO && t.firmas === 'completas';
}

/** Id de un estado que Parámetros aún no ha creado (p. ej. AJUSTE_CONTRATISTA en 0). */
const SIN_ID = 0;

/** Una fila que pasa por un estado sin id no se conecta al flujo hasta que exista el parámetro. */
function filaActiva(t: TransicionEstado): boolean {
  return t.destino !== SIN_ID && !t.origen.includes(SIN_ID);
}

/**
 * Firmas de la ronda actual según el historial de estados internos del contrato (del más
 * antiguo al más reciente, con el actual al final): cuentan desde la última entrada a
 * EN_REVISION_CONTRAPARTES (C15–C17) o, si es posterior, desde el último RECHAZADO: un
 * rechazo cierra la ronda aunque el historial no tenga EN_REVISION_CONTRAPARTES (contratos
 * que empezaron a firmarse con el flujo anterior). Sin ninguna de las dos, cuenta todo.
 */
export function firmasDeLaRonda(historial: number[]): { ordenador: boolean; contratista: boolean } {
  const inicio = Math.max(
    historial.lastIndexOf(EI.EN_REVISION_CONTRAPARTES),
    historial.lastIndexOf(EI.RECHAZADO)
  );
  const ronda = historial.slice(inicio + 1);
  return {
    ordenador: ronda.includes(EI.FIRMADO_ORDENADOR),
    contratista: ronda.includes(EI.FIRMADO_CONTRATISTA),
  };
}

/**
 * La fila cumple su condición de firmas con el historial. Sin historial se toma solo el
 * estado actual: en FIRMADO_ORDENADOR o FIRMADO_CONTRATISTA falta la firma de la otra parte.
 */
function cumpleFirmas(t: TransicionEstado, historial: number[]): boolean {
  if (!t.firmas) return true;
  const { ordenador, contratista } = firmasDeLaRonda(historial);
  return (t.firmas === 'completas') === (ordenador && contratista);
}

function historialOActual(historial: number[] | undefined, origen: number | null): number[] {
  return historial ?? (origen === null ? [] : [origen]);
}

function filasActivasDesde(
  unidadEjecutora: number,
  origen: number | null,
  historial?: number[]
): TransicionEstado[] {
  const estados = historialOActual(historial, origen);
  return (TRANSICIONES[unidadEjecutora] ?? []).filter(
    (t) => filaActiva(t) && t.origen.includes(origen) && cumpleFirmas(t, estados)
  );
}

/**
 * Rol con el que el usuario actúa sobre un contrato de la unidad ejecutora en el estado
 * interno `origen`: el primero de sus roles que figura en una fila activa con ese origen.
 * Devuelve `''` si ninguno figura. `historial` (del más antiguo al actual) decide las filas
 * que dependen de las firmas de la ronda.
 */
export function rolEnTurno(
  unidadEjecutora: number,
  origen: number | null,
  rolesUsuario: string[],
  historial?: number[]
): string {
  const filas = filasActivasDesde(unidadEjecutora, origen, historial);
  return rolesUsuario.find((rol) => filas.some((t) => t.roles.includes(rol))) ?? '';
}

/** Eventos que el usuario puede disparar sobre un contrato de la unidad en el estado `origen`. */
export function eventosDisponibles(
  unidadEjecutora: number,
  origen: number | null,
  rolesUsuario: string[],
  historial?: number[]
): Evento[] {
  const eventos = filasActivasDesde(unidadEjecutora, origen, historial)
    .filter((t) => t.roles.some((rol) => rolesUsuario.includes(rol)))
    .map((t) => t.evento);
  return [...new Set(eventos)];
}

const EVENTOS_DE_APROBACION: Evento[] = [EVENTOS.APROBAR, EVENTOS.REVISAR, EVENTOS.FIRMAR];
const EVENTOS_ENCADENADOS: Evento[] = [
  EVENTOS.ENVIAR_A_ORDENADOR,
  EVENTOS.ENVIAR_A_CONTRATISTA,
  EVENTOS.AUTOMATICO,
];

/**
 * Transiciones que registra la aprobación del actor en turno, en orden: la de aprobar,
 * revisar o firmar y, si desde su destino sigue un envío o un paso automático del mismo
 * actor (o sin actor), también esa (un clic, dos estados). Si en ese estado el actor solo
 * puede enviar (retorno desde AJUSTE_CONTRATISTA en IDEXUD, E16), ese envío es el paso.
 * La segunda firma de Rectoría es un solo paso: el cierre (C17, MINUTA_APROBADA) lo registra
 * el MID en la misma solicitud. Devuelve `[]` si no está permitida.
 */
export function pasosDeAprobacion(
  unidadEjecutora: number,
  origen: number | null,
  rol: string,
  historial?: number[]
): TransicionEstado[] {
  const filas = filasActivasDesde(unidadEjecutora, origen, historial).filter((t) =>
    t.roles.includes(rol)
  );
  const primera =
    filas.find((t) => EVENTOS_DE_APROBACION.includes(t.evento)) ??
    filas.find((t) => EVENTOS_ENCADENADOS.includes(t.evento));
  if (!primera) return [];
  const tras = [...historialOActual(historial, origen), primera.destino];
  const siguiente = filasActivasDesde(unidadEjecutora, primera.destino, tras).find(
    (t) =>
      EVENTOS_ENCADENADOS.includes(t.evento) &&
      !registraElServidor(t) &&
      (t.roles.length === 0 || t.roles.includes(rol))
  );
  return siguiente ? [primera, siguiente] : [primera];
}

/**
 * Transición de un evento sin encadenar (enviar, rechazar, declinar, registrar) para el actor
 * en turno. Igual que `resolverTransicion`, pero ignora las filas que pasan por un estado sin id
 * y las que no cumplen su condición de firmas con el historial.
 */
export function transicionActiva(
  unidadEjecutora: number,
  origen: number | null,
  evento: Evento,
  rol?: string,
  historial?: number[]
): TransicionEstado | null {
  const t = resolverTransicion(unidadEjecutora, origen, evento, rol);
  return t && filaActiva(t) && cumpleFirmas(t, historialOActual(historial, origen)) ? t : null;
}
