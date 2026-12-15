import { environment } from 'src/environments/environment';

/**
 * Máquina de estados del flujo de aprobación de minuta.
 *
 * Cada fila reproduce una fila de las matrices validadas de la documentación
 * (Rectoría, IDEXUD). La máquina termina en FIRMAS_COMPLETAS, que se registra cuando
 * el abogado (a) revisa el contrato firmado por las partes y no requiere modificación.
 * El tramo posterior (registro de la póliza y acta de aprobación) no se incluye.
 * Una transición que no figura en la tabla no está permitida.
 */

const { ESTADOS_INTERNOS: EI, ESTADOS_GENERALES: EG, UNIDADES_EJECUTORAS: UE } = environment;

export const ROLES = {
  ABOGADO_RECTORIA: 'ABOGADO_CONTRATACION_RECTOR',
  JEFE_RECTORIA: 'JEFE_CONTRATACION_RECTOR',
  ABOGADO_IDEXUD: 'ABOGADO_CONTRATACION_IDEXUD',
  JEFE_IDEXUD: 'JEFE_CONTRATACION_IDEXUD',
  RESPONSABLE_PROYECTO_IDEXUD: 'RESPONSABLE_PROYECTO_IDEXUD',
  FINANCIERA_IDEXUD: 'FINANCIERA_CONTRATACION_IDEXUD',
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
  /** El jefe no da su visto bueno, pero el contrato continúa (Rectoría, #437). */
  CONTINUAR_SIN_APROBACION: 'continuar-sin-aprobacion',
  // IDEXUD: envíos que no se encadenan con la aprobación anterior.
  ENVIAR_A_PROYECTO: 'enviar-a-proyecto',
  ENVIAR_POLIZA_A_CONTRATISTA: 'enviar-poliza-a-contratista',
  ENVIAR_A_ABOGADO: 'enviar-a-abogado',
  ENVIAR_A_FINANCIERA: 'enviar-a-financiera',
  ENVIAR_A_FIRMA_JEFE: 'enviar-a-firma-jefe',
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
    origen: [EI.APROBADO_JEFE],
    evento: EVENTOS.ENVIAR_A_ORDENADOR,
    actividad: 'Enviar Contrato a Ordenador del Gasto',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.EN_FIRMA_ORDENADOR,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P9'],
  },
  {
    // C15 (#437): el jefe no da su visto bueno, pero el contrato continúa.
    // No es una aprobación: no pasa por APROBADO_JEFE.
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.CONTINUAR_SIN_APROBACION,
    actividad: 'Continuar sin aprobación del Jefe Oficina',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.SIN_APROBACION_JEFE,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    // C16 (#437): se encadena a C15 en el mismo clic, igual que C6 tras la aprobación.
    origen: [EI.SIN_APROBACION_JEFE],
    evento: EVENTOS.ENVIAR_A_ORDENADOR,
    actividad: 'Enviar Contrato a Ordenador del Gasto',
    roles: [ROLES.JEFE_RECTORIA],
    destino: EI.EN_FIRMA_ORDENADOR,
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
    origen: [EI.FIRMADO_ORDENADOR],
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
    evento: EVENTOS.SOLICITAR_AJUSTE,
    actividad: 'Revisar Contrato Firmado por las partes y póliza',
    roles: [ROLES.ABOGADO_RECTORIA],
    destino: EI.AJUSTE_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P12'],
  },
  {
    origen: [EI.FIRMADO_CONTRATISTA],
    evento: EVENTOS.APROBAR,
    actividad: 'Revisar Contrato Firmado por las partes y póliza',
    roles: [ROLES.ABOGADO_RECTORIA],
    destino: EI.FIRMAS_COMPLETAS,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // Actor por definir en la matriz: se restringe al abogado (a) que solicitó el ajuste.
    origen: [EI.AJUSTE_CONTRATISTA],
    evento: EVENTOS.ENVIAR_A_CONTRATISTA,
    actividad: 'Sin actividad definida en el diagrama',
    roles: [ROLES.ABOGADO_RECTORIA],
    destino: EI.EN_FIRMA_CONTRATISTA,
    estadoGeneral: EG.SUSCRITO,
    pendiente: ['P12'],
  },
];

const TRANSICIONES_IDEXUD: TransicionEstado[] = [
  {
    origen: [null],
    evento: EVENTOS.REGISTRAR,
    actividad: 'Actualizar minuta en el sistema',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.BORRADOR,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: BORRADOR_O_RECHAZADO,
    evento: EVENTOS.ENVIAR_A_PROYECTO,
    actividad: 'Enviar minuta para revisión del proyecto',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.EN_REVISION_PROYECTO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.EN_REVISION_PROYECTO],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisión de la minuta · Devolver al abogado para corrección',
    roles: [ROLES.RESPONSABLE_PROYECTO_IDEXUD],
    destino: EI.RECHAZADO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.EN_REVISION_PROYECTO],
    evento: EVENTOS.APROBAR,
    actividad: 'Revisión de la minuta',
    roles: [ROLES.RESPONSABLE_PROYECTO_IDEXUD],
    destino: EI.APROBADO_PROYECTO,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    // E5 «Expedición de póliza» no tiene estado propio: ocurre en APROBADO_PROYECTO.
    origen: [EI.APROBADO_PROYECTO],
    evento: EVENTOS.ENVIAR_POLIZA_A_CONTRATISTA,
    actividad: 'Enviar a firma del contratista junto póliza',
    roles: [ROLES.RESPONSABLE_PROYECTO_IDEXUD],
    destino: EI.EN_FIRMA_CONTRATISTA,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.EN_FIRMA_CONTRATISTA],
    evento: EVENTOS.FIRMAR,
    actividad: 'Revisión y firma de minuta y póliza · Enviar minuta y póliza firmada al proyecto',
    roles: [ROLES.PROVEEDOR],
    destino: EI.FIRMADO_CONTRATISTA,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    // «¿Esta de acuerdo con lo pactado?» = No: fin del proceso.
    origen: [EI.EN_FIRMA_CONTRATISTA],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisión y firma de minuta y póliza',
    roles: [ROLES.PROVEEDOR],
    destino: EI.DECLINADO,
    estadoGeneral: EG.DECLINADO,
  },
  {
    // Pasa a SUSCRITO: el MID asigna el número de contrato.
    origen: [EI.FIRMADO_CONTRATISTA],
    evento: EVENTOS.ENVIAR_A_ABOGADO,
    actividad: 'Revisión de minuta y póliza firmadas · Enviar minuta, póliza y RUT al abogado',
    roles: [ROLES.RESPONSABLE_PROYECTO_IDEXUD],
    destino: EI.EN_REVISION_ABOGADO,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // Vuelve a POR SUSCRIBIR y conserva el número de contrato.
    origen: [EI.EN_REVISION_ABOGADO],
    evento: EVENTOS.SOLICITAR_AJUSTE,
    actividad: 'Revisar la documentación',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.AJUSTE_DOCUMENTOS,
    estadoGeneral: EG.POR_SUSCRIBIR,
  },
  {
    origen: [EI.AJUSTE_DOCUMENTOS],
    evento: EVENTOS.ENVIAR_A_ABOGADO,
    actividad: 'Revisión de minuta y póliza firmadas · Enviar minuta, póliza y RUT al abogado',
    roles: [ROLES.RESPONSABLE_PROYECTO_IDEXUD],
    destino: EI.EN_REVISION_ABOGADO,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // E12 «Registrar póliza» no tiene estado propio: ocurre en EN_REVISION_ABOGADO.
    origen: [EI.EN_REVISION_ABOGADO],
    evento: EVENTOS.ENVIAR_A_FINANCIERA,
    actividad: 'Enviar documentación al área financiera',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.EN_REVISION_FINANCIERA,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_REVISION_FINANCIERA],
    evento: EVENTOS.ENVIAR_A_FIRMA_JEFE,
    actividad:
      'Revisión de documentación y de disponibilidad presupuestal · Enviar para revisión y firma del jefe de la oficina de extensión',
    roles: [ROLES.FINANCIERA_IDEXUD],
    destino: EI.EN_REVISION_JEFE,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.APROBAR,
    actividad: 'Revisión de RP y minuta firmada por las partes',
    roles: [ROLES.JEFE_IDEXUD],
    destino: EI.APROBADO_JEFE,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    // «¿Los documentos son correctos?» = No: regresa a «Revisar la documentación».
    origen: [EI.EN_REVISION_JEFE],
    evento: EVENTOS.RECHAZAR,
    actividad: 'Revisión de RP y minuta firmada por las partes',
    roles: [ROLES.JEFE_IDEXUD],
    destino: EI.EN_REVISION_ABOGADO,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.APROBADO_JEFE],
    evento: EVENTOS.FIRMAR,
    actividad: 'Firma y envio de RP al abogado responsable',
    roles: [ROLES.JEFE_IDEXUD],
    destino: EI.FIRMAS_COMPLETAS,
    estadoGeneral: EG.SUSCRITO,
  },
  {
    origen: [EI.RECHAZADO],
    evento: EVENTOS.DECLINAR,
    actividad: 'Declinar contrato',
    roles: [ROLES.ABOGADO_IDEXUD],
    destino: EI.DECLINADO,
    estadoGeneral: EG.DECLINADO,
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

/** Id de un estado que Parámetros aún no ha creado (p. ej. AJUSTE_CONTRATISTA en 0). */
const SIN_ID = 0;

/** Una fila que pasa por un estado sin id no se conecta al flujo hasta que exista el parámetro. */
function filaActiva(t: TransicionEstado): boolean {
  return t.destino !== SIN_ID && !t.origen.includes(SIN_ID);
}

function filasActivasDesde(unidadEjecutora: number, origen: number | null): TransicionEstado[] {
  return (TRANSICIONES[unidadEjecutora] ?? []).filter(
    (t) => filaActiva(t) && t.origen.includes(origen)
  );
}

/**
 * Rol con el que el usuario actúa sobre un contrato de la unidad ejecutora en el estado
 * interno `origen`: el primero de sus roles que figura en una fila activa con ese origen.
 * Devuelve `''` si ninguno figura.
 */
export function rolEnTurno(
  unidadEjecutora: number,
  origen: number | null,
  rolesUsuario: string[]
): string {
  const filas = filasActivasDesde(unidadEjecutora, origen);
  return rolesUsuario.find((rol) => filas.some((t) => t.roles.includes(rol))) ?? '';
}

/** Eventos que el usuario puede disparar sobre un contrato de la unidad en el estado `origen`. */
export function eventosDisponibles(
  unidadEjecutora: number,
  origen: number | null,
  rolesUsuario: string[]
): Evento[] {
  const eventos = filasActivasDesde(unidadEjecutora, origen)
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
/** Envíos de IDEXUD: son el paso del actor en turno, pero no se encadenan tras una aprobación. */
const EVENTOS_DE_ENVIO: Evento[] = [
  EVENTOS.ENVIAR_POLIZA_A_CONTRATISTA,
  EVENTOS.ENVIAR_A_ABOGADO,
  EVENTOS.ENVIAR_A_FINANCIERA,
  EVENTOS.ENVIAR_A_FIRMA_JEFE,
];

/**
 * Transiciones que registra la aprobación del actor en turno, en orden: la de aprobar,
 * revisar o firmar y, si desde su destino sigue un envío o un paso automático del mismo
 * actor (o sin actor), también esa (un clic, dos estados). Si en ese estado el actor solo
 * puede enviar (retorno desde AJUSTE_CONTRATISTA, C14/E16), ese envío es el paso.
 * Devuelve `[]` si no está permitida.
 */
export function pasosDeAprobacion(
  unidadEjecutora: number,
  origen: number | null,
  rol: string
): TransicionEstado[] {
  const filas = filasActivasDesde(unidadEjecutora, origen).filter((t) => t.roles.includes(rol));
  const primera =
    filas.find((t) => EVENTOS_DE_APROBACION.includes(t.evento)) ??
    filas.find((t) => EVENTOS_ENCADENADOS.includes(t.evento)) ??
    filas.find((t) => EVENTOS_DE_ENVIO.includes(t.evento));
  if (!primera) return [];
  const siguiente = filasActivasDesde(unidadEjecutora, primera.destino).find(
    (t) =>
      EVENTOS_ENCADENADOS.includes(t.evento) && (t.roles.length === 0 || t.roles.includes(rol))
  );
  return siguiente ? [primera, siguiente] : [primera];
}

/**
 * Transición de un evento sin encadenar (enviar, rechazar, declinar, registrar) para el actor
 * en turno. Igual que `resolverTransicion`, pero ignora las filas que pasan por un estado sin id.
 */
export function transicionActiva(
  unidadEjecutora: number,
  origen: number | null,
  evento: Evento,
  rol?: string
): TransicionEstado | null {
  const t = resolverTransicion(unidadEjecutora, origen, evento, rol);
  return t && filaActiva(t) ? t : null;
}
