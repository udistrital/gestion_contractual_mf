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

const EI = environment.ESTADOS_INTERNOS;
// Estados de Rectoría de la #437 (rama feature/437-sin-aprobacion-jefe) que aún no están en el
// environment de esta rama. Se nombran aquí para que el tablero los contemple antes y después
// de integrar esa rama; mientras no estén en environment se tratan como sin id.
const CLAVES_437 = ['ENVIADO_SIN_APROBACION', 'EN_REVISION_CONTRAPARTES', 'MINUTA_APROBADA'] as const;
export type ClaveEstadoInterno = keyof typeof EI | (typeof CLAVES_437)[number];
const CLAVES_ESTADOS_INTERNOS: ClaveEstadoInterno[] = [
  ...(Object.keys(EI) as ClaveEstadoInterno[]),
  ...CLAVES_437.filter((clave) => !(clave in EI)),
];

// Id de un estado interno para el tablero. Los que aún no tienen id en Parámetros (0)
// reciben un id provisional negativo y único: ningún registro lo tiene, pero así el tablero
// los nombra y los ubica en las etapas sin que se confundan entre sí. Al crearse el
// parámetro y registrarse su id en environment, se usa ese id sin más cambios.
export function idEstadoInterno(clave: ClaveEstadoInterno): number {
  return (EI as Record<string, number>)[clave] || -(CLAVES_ESTADOS_INTERNOS.indexOf(clave) + 1);
}

// Nombres cortos de los estados internos (Parámetros tipo 141) para alertas y etapas
const NOMBRES_POR_CLAVE: Partial<Record<ClaveEstadoInterno, string>> = {
  BORRADOR: 'Borrador',
  EN_REVISION_JEFE: 'En revisión del jefe',
  APROBADO_JEFE: 'Aprobado por el jefe',
  ENVIADO_SIN_APROBACION: 'Enviado sin aprobación',
  EN_REVISION_CONTRAPARTES: 'En revisión de las partes',
  EN_REVISION_ORDENADOR: 'En revisión del ordenador',
  REVISADO_ORDENADOR: 'Revisado por el ordenador',
  EN_FIRMA_ORDENADOR: 'En firma del ordenador',
  FIRMADO_ORDENADOR: 'Firmado por el ordenador',
  EN_FIRMA_CONTRATISTA: 'En firma del contratista',
  FIRMADO_CONTRATISTA: 'Firmado por el contratista',
  AJUSTE_CONTRATISTA: 'En ajuste del contratista',
  EN_REVISION_PROYECTO: 'En revisión del proyecto',
  APROBADO_PROYECTO: 'Aprobado por el proyecto',
  EN_REVISION_ABOGADO: 'En revisión del abogado(a)',
  AJUSTE_DOCUMENTOS: 'Ajuste de documentos',
  EN_REVISION_FINANCIERA: 'En revisión financiera',
  FIRMAS_COMPLETAS: 'Firmas completas',
  MINUTA_APROBADA: 'Minuta aprobada',
  RECHAZADO: 'Rechazado',
  DECLINADO: 'Declinado',
};
export const NOMBRES_ESTADOS_INTERNOS: Record<number, string> = Object.fromEntries(
  Object.entries(NOMBRES_POR_CLAVE).map(([clave, nombre]) => [idEstadoInterno(clave as ClaveEstadoInterno), nombre])
);

// Catálogo de estados internos de Por suscribir y Suscrito, por unidad ejecutora, en
// el orden del flujo de aprobación (flujoEstados en rolesEstados.ts). Se arma por clave y no
// recorriendo flujoEstados porque los estados sin id (0) colisionan como llaves de ese objeto.
export type EstadoConEtapas = 'porSuscribir' | 'suscrito';
export const ETAPAS_TABLERO: Record<number, Record<EstadoConEtapas, ClaveEstadoInterno[]>> = {
  [environment.UNIDADES_EJECUTORAS.RECTORIA]: {
    porSuscribir: ['BORRADOR', 'EN_REVISION_JEFE', 'APROBADO_JEFE'],
    // #437: ordenador y contratista firman en cualquier orden (ver ordenDeFirmas) y la
    // segunda firma cierra en Minuta aprobada
    suscrito: [
      'EN_REVISION_CONTRAPARTES',
      'EN_FIRMA_ORDENADOR',
      'FIRMADO_ORDENADOR',
      'EN_FIRMA_CONTRATISTA',
      'FIRMADO_CONTRATISTA',
      'MINUTA_APROBADA',
    ],
  },
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    porSuscribir: ['BORRADOR', 'EN_REVISION_PROYECTO', 'APROBADO_PROYECTO', 'EN_FIRMA_CONTRATISTA', 'FIRMADO_CONTRATISTA'],
    suscrito: ['EN_REVISION_ABOGADO', 'EN_REVISION_FINANCIERA', 'EN_REVISION_JEFE', 'APROBADO_JEFE', 'FIRMAS_COMPLETAS'],
  },
};

// Estados internos que no están en el catálogo de la unidad y la etapa cuyo lugar ocupan en el modal
export const ETAPA_QUE_OCUPA: Partial<Record<ClaveEstadoInterno, ClaveEstadoInterno>> = {
  // El abogado(a) ajusta y vuelve a enviar
  RECHAZADO: 'BORRADOR',
  // Rectoría (#437): el jefe no aprueba, pero el contrato continúa
  ENVIADO_SIN_APROBACION: 'APROBADO_JEFE',
  // Rectoría: sale de la firma del contratista y vuelve a ella tras el ajuste
  AJUSTE_CONTRATISTA: 'EN_FIRMA_CONTRATISTA',
  // IDEXUD: vuelve a Por suscribir tras la firma del contratista hasta ajustar los documentos
  AJUSTE_DOCUMENTOS: 'FIRMADO_CONTRATISTA',
  // Rectoría: contratos que cerraron la firma con el flujo anterior a la #437
  FIRMAS_COMPLETAS: 'MINUTA_APROBADA',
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
