import { environment } from 'src/environments/environment';

export type EstadoClave =
  | 'porSuscribir'
  | 'suscrito'
  | 'legalizado'
  | 'enEjecucion'
  | 'declinado';

export type RolTablero = 'JEFE' | 'ABOGADO';

// Únicos roles con tablero: el jefe ve todos los contratos de su unidad ejecutora y el
// abogado los propios. Cada unidad (contrato_general.unidad_ejecutora_id) ve solo los suyos.
export const ROLES_TABLERO: Record<string, { rol: RolTablero; unidad: number }> = {
  JEFE_CONTRATACION_RECTOR: { rol: 'JEFE', unidad: environment.UNIDADES_EJECUTORAS.RECTORIA },
  JEFE_CONTRATACION_IDEXUD: { rol: 'JEFE', unidad: environment.UNIDADES_EJECUTORAS.IDEXUD },
  ABOGADO_CONTRATACION_RECTOR: { rol: 'ABOGADO', unidad: environment.UNIDADES_EJECUTORAS.RECTORIA },
  ABOGADO_CONTRATACION_IDEXUD: { rol: 'ABOGADO', unidad: environment.UNIDADES_EJECUTORAS.IDEXUD },
};

export interface EstadoTablero {
  clave: EstadoClave;
  id: number;
  nombre: string;
  icono: string;
  descripcion: string;
}

// Orden y textos de las tarjetas de resumen (mockup treemap)
export const ESTADOS_TABLERO: EstadoTablero[] = [
  {
    clave: 'porSuscribir',
    id: environment.ESTADOS_GENERALES.POR_SUSCRIBIR,
    nombre: 'Por suscribir',
    icono: 'edit_note',
    descripcion: 'Pendientes de firma de las partes',
  },
  {
    clave: 'suscrito',
    id: environment.ESTADOS_GENERALES.SUSCRITO,
    nombre: 'Suscrito',
    icono: 'draw',
    descripcion: 'Firmados, pendientes de legalizar',
  },
  {
    clave: 'legalizado',
    id: environment.ESTADOS_GENERALES.LEGALIZADO,
    nombre: 'Legalizado',
    icono: 'verified',
    descripcion: 'Pólizas y RP aprobados',
  },
  {
    clave: 'enEjecucion',
    id: environment.ESTADOS_GENERALES.EN_EJECUCION,
    nombre: 'En ejecución',
    icono: 'play_circle',
    descripcion: 'Con acta de inicio',
  },
  {
    clave: 'declinado',
    id: environment.ESTADOS_GENERALES.DECLINADO,
    nombre: 'Declinado',
    icono: 'cancel',
    descripcion: 'Anulados o rechazados',
  },
];

// Días que puede durar un contrato en un estado antes de generar alerta.
// Por defecto 3; los casos que admiten hasta 5 días se registran en
// DIAS_ALERTA_POR_ESTADO cuando el área los confirme.
export const DIAS_ALERTA_POR_DEFECTO = 3;
export const DIAS_ALERTA_MAXIMO = 5;
export const DIAS_ALERTA_POR_ESTADO: Partial<Record<EstadoClave, number>> = {};

// paso-info-general guardaba el estado inicial con usuario_id fijo en 1,
// por lo que ese id no identifica a ningún abogado.
export const USUARIO_ID_GENERICO = 1;

// Nombres cortos de los estados internos (Parámetros tipo 141) para alertas y etapas
const EI = environment.ESTADOS_INTERNOS;
export const NOMBRES_ESTADOS_INTERNOS: Record<number, string> = {
  [EI.BORRADOR]: 'Borrador',
  [EI.EN_REVISION_JEFE]: 'En revisión del jefe',
  [EI.APROBADO_JEFE]: 'Aprobado por el jefe',
  [EI.EN_REVISION_ORDENADOR]: 'En revisión del ordenador',
  [EI.REVISADO_ORDENADOR]: 'Revisado por el ordenador',
  [EI.EN_FIRMA_ORDENADOR]: 'En firma del ordenador',
  [EI.FIRMADO_ORDENADOR]: 'Firmado por el ordenador',
  [EI.EN_FIRMA_CONTRATISTA]: 'En firma del contratista',
  [EI.FIRMADO_CONTRATISTA]: 'Firmado por el contratista',
  [EI.EN_REVISION_PROYECTO]: 'En revisión del proyecto',
  [EI.APROBADO_PROYECTO]: 'Aprobado por el proyecto',
  [EI.EN_REVISION_ABOGADO]: 'En revisión del abogado(a)',
  [EI.AJUSTE_DOCUMENTOS]: 'Ajuste de documentos',
  [EI.EN_REVISION_FINANCIERA]: 'En revisión financiera',
  [EI.FIRMAS_COMPLETAS]: 'Firmas completas',
  [EI.RECHAZADO]: 'Rechazado',
  [EI.DECLINADO]: 'Declinado',
};

export interface ContratoTablero {
  id: number;
  numero: string;
  vigencia: string;
  estado: EstadoClave | null;
  diasEnEstado: number;
  fechaFinal: Date | null;
  dependenciaId: number | null;
  dependencia: string;
  abogadoId: number | null;
  abogado: string;
  // Estado interno actual y días en él (sin dato: se alerta por el estado general)
  estadoInternoId?: number | null;
  diasEnEstadoInterno?: number;
  unidadId?: number;
}

export type ConteoEstados = Record<EstadoClave, number> & { total: number };

export interface GrupoContratos extends ConteoEstados {
  clave: string;
  nombre: string;
}

export type TipoAlerta = Exclude<EstadoClave, 'declinado'>;

export interface AlertaContrato {
  tipo: TipoAlerta;
  contrato: ContratoTablero;
  dias: number;
  texto: string;
  prioridad: 'alta' | 'media';
}

// Registro del historial de estados de un contrato (GET tableros/contratos/:id/estados del MID)
export interface EstadoHistorial {
  estado_parametro_id: number | null;
  estado_interno_parametro_id: number | null;
  fecha_creacion: string | null;
  actual: boolean;
}

export interface EtapaInterna {
  id: number;
  nombre: string;
  situacion: 'completada' | 'actual' | 'pendiente';
  // dd/mm/aaaa en que entró a la etapa; null si no hay registro
  fecha: string | null;
}
