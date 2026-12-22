/**
 * Flujo del acta de aprobación de póliza (udistrital/argo_documentacion#447). El MID decide
 * las transiciones y responde las acciones del usuario en `GET /polizas/estados`: el MF no
 * copia la tabla de transiciones, solo muestra lo que llega en `acciones`.
 */

export type CodigoEstadoPoliza =
  | 'POR_REGISTRAR_ACTA'
  | 'REGISTRADA'
  | 'EN_REVISION_JEFE'
  | 'ACTA_APROBADA_JEFE'
  | 'EN_REVISION_SUPERVISOR'
  | 'ACTA_APROBADA_SUPERVISOR'
  | 'RECHAZADA';

export type EventoPoliza = 'registrar-acta' | 'enviar-a-jefe' | 'aprobar' | 'rechazar';

export type ActorPoliza = 'abogado' | 'jefe' | 'supervisor';

export interface EstadoPoliza {
  id: number | null;
  estado_parametro_id: number;
  codigo: CodigoEstadoPoliza;
  motivo: string | null;
  usuario_id: number | null;
  usuario_rol: string | null;
  fecha_creacion: string | null;
  /** Póliza anterior al flujo, tomada como POR_REGISTRAR_ACTA sin registro de estado. */
  inferido: boolean;
}

export interface AccionPoliza {
  evento: EventoPoliza;
  actividad: string;
  actor: ActorPoliza;
  /** Rol que se envía como `usuario_rol`; lo define el MID. */
  rol: string;
  destino: CodigoEstadoPoliza;
  siguiente?: CodigoEstadoPoliza;
  requiere_motivo: boolean;
  requiere_documento: boolean;
}

export interface ActaPoliza {
  id: number;
  documento_id: number;
  documento_enlace: string;
  tipo_documento_id?: number;
  usuario_id?: number | null;
  usuario_rol?: string | null;
  fecha_creacion?: string | null;
}

export interface ConsultaEstadosPoliza {
  poliza_id: number;
  contrato_general_id: number;
  unidad_ejecutora_id: number;
  /** false: la unidad no tiene el flujo (IDEXUD). */
  flujo: boolean;
  estado: EstadoPoliza | null;
  historial: EstadoPoliza[];
  acta: ActaPoliza | null;
  /** El MID no pudo verificar si el usuario es el supervisor principal. */
  aviso?: string;
  acciones: AccionPoliza[];
}

export interface DocumentoActaPoliza {
  documento_id: number;
  documento_enlace: string;
}

export interface CambioEstadoPoliza {
  evento: EventoPoliza;
  usuario_id: number;
  usuario_rol: string;
  motivo?: string;
  documento?: DocumentoActaPoliza;
}

export interface ResultadoEventoPoliza {
  poliza_id: number;
  evento: EventoPoliza;
  estado: EstadoPoliza;
  estados: EstadoPoliza[];
  acta: ActaPoliza | null;
  actas_desactivadas: number[];
  actas_sin_desactivar: number[];
}

export const MAXIMO_MOTIVO_POLIZA = 250;

export const NOMBRE_ESTADO_POLIZA: Record<CodigoEstadoPoliza, string> = {
  POR_REGISTRAR_ACTA: 'Por registrar acta',
  REGISTRADA: 'Acta registrada',
  EN_REVISION_JEFE: 'En revisión del jefe',
  ACTA_APROBADA_JEFE: 'Aprobada por el jefe',
  EN_REVISION_SUPERVISOR: 'En revisión del supervisor',
  ACTA_APROBADA_SUPERVISOR: 'Aprobada por el supervisor',
  RECHAZADA: 'Rechazada',
};

/** Estados en que se edita la póliza (#447, punto 6). */
export const ESTADOS_POLIZA_EDITABLES: ReadonlyArray<CodigoEstadoPoliza> = [
  'POR_REGISTRAR_ACTA',
  'REGISTRADA',
  'RECHAZADA',
];

/** Estados en que se editan los amparos: en REGISTRADA no, porque ya hay acta cargada. */
export const ESTADOS_AMPAROS_EDITABLES: ReadonlyArray<CodigoEstadoPoliza> = [
  'POR_REGISTRAR_ACTA',
  'RECHAZADA',
];

const NOMBRE_ROL: Record<string, string> = {
  ABOGADO_CONTRATACION_RECTOR: 'Abogado de contratación (Rectoría)',
  JEFE_CONTRATACION_RECTOR: 'Jefe de contratación (Rectoría)',
  ABOGADO_CONTRATACION_IDEXUD: 'Abogado de contratación (IDEXUD)',
  JEFE_CONTRATACION_IDEXUD: 'Jefe de contratación (IDEXUD)',
};

export const nombreEstadoPoliza = (codigo: CodigoEstadoPoliza | null | undefined): string =>
  codigo ? (NOMBRE_ESTADO_POLIZA[codigo] ?? codigo) : 'Sin estado';

/** Nombre legible del rol; el del supervisor (aún sin definir) se muestra como llega. */
export const nombreRolPoliza = (rol: string | null | undefined): string =>
  rol ? (NOMBRE_ROL[rol] ?? rol) : '';

/** Texto del botón de cada acción que llega del MID. */
export function etiquetaAccionPoliza(accion: AccionPoliza): string {
  switch (accion.evento) {
    case 'registrar-acta':
      return 'Cargar acta firmada';
    case 'enviar-a-jefe':
      return 'Enviar al jefe';
    case 'rechazar':
      return 'Rechazar';
    case 'aprobar':
      if (accion.actor === 'jefe') {
        return accion.requiere_documento
          ? 'Aprobar y cargar acta firmada'
          : 'Reintentar aprobación';
      }
      return 'Aprobar acta';
    default:
      return accion.actividad;
  }
}
