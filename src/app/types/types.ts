export interface ContratoGeneral {
  id?: number;
  tipo_compromiso_id?: number;
  tipo_contrato_id?: number;
  perfil_contratista_id?: number;
  fecha_suscripcion_estudio?: Date;
  aplica_poliza?: boolean;
  modalidad_seleccion_id?: number;
  tipo_control_id?: number;
  tipologia_especifica_id?: number;
  regimen_contratacion_id?: number;
  procedimiento_id?: number;
  plazo_ejecucion?: number;
  unidad_ejecucion_id?: number;
  tipo_moneda_id?: number;
  valor_pesos?: number;
  tipo_gasto_id?: number;
  origen_recursos_id?: number;
  origen_presupuesto_id?: number;
  tema_gasto_inversion_id?: number;
  valor_contrato_me?: number;
  valor_tasa_cambio?: number;
  medio_pago_id?: number;
  clausula_registro_presupuestal?: boolean;
  modo_pago?: string;
  objeto?: string;
  justificacion?: string;
  actividades?: string;
  condiciones?: string;
  observaciones?: string;
  vigencia?: string;
  vigencia_id?: number;
  consecutivo_elaboracion?: string;
  fecha_inicial?: Date;
  fecha_final?: Date;
  usuario_legado?: string;
  numero_contrato?: string;
  unidad_ejecutora_id: number;
  estados?: any;
  /** En la consulta del ordenador: `false` si el contrato no es del ordenador que consulta. */
  ordenador_propio?: boolean;
  contratista?: any;
  // Contratista y solicitante viven en contrato_general.
  proveedor_numero_documento?: string;
  tipo_persona_id?: number | null;
  clase_proveedor_id?: number | null;
  dependencia_solicitante_id?: number | null;
}

/** FK del CRUD: se envía y llega como objeto con el id (p. ej. contrato_general_id: { id: 42 }). */
export interface ReferenciaCrud {
  id: number;
}

/** Consulta de listas del CRUD (query=campo:valor,..., limit, sortby, order). */
export interface ConsultaCrud {
  query: string;
  limit: number;
  sortby?: string;
  order?: string;
  fields?: string;
}

export interface CDPContratoCRUD {
  id?: number;
  numero_cdp_id: number;
  fecha_registro: string;
  vigencia_cdp_id: number;
  contrato_general_id: ReferenciaCrud | null;
  /** Parte del CDP que toma el contrato; el CRUD responde null si no se ha guardado. */
  valor_a_tomar?: number | null;
}

export interface CDP {
  vigencia: string;
  num_sol_adq: string;
  numero_disponibilidad: string;
  valor_contratacion: number | string;
  nombre_dependencia: string;
  descripcion: string;
  estado: string;
  valor_a_tomar?: number | string;
}

export interface EstadoContrato {
  contrato_general_id: ReferenciaCrud;
  usuario_id: number;
  usuario_rol: string;
  estado_parametro_id: number;
  estado_interno_parametro_id: number;
  motivo?: string;
}

/** Estado registrado en el CRUD (POST estados-contrato/): lo enviado, con su id. */
export interface EstadoContratoCrud extends EstadoContrato {
  id: number;
  activo?: boolean;
  fecha_creacion?: string;
}

/** Cambio de estado que recibe el MID; el contrato va en la ruta y el número lo asigna el MID. */
export type CambioEstadoContrato = Omit<EstadoContrato, 'contrato_general_id'>;

export interface SedeContratoMidResponse {
  Id: number;
  Nombre: string;
}

export interface DependenciaContratoMidResponse {
  id: number;
  nombre: string;
}

/** GET espacios-fisicos/dependencias/{id} del MID: la dependencia y las sedes donde está en Oikos. */
export interface DependenciaConSedesMidResponse extends DependenciaContratoMidResponse {
  sedes: DependenciaContratoMidResponse[];
}

export interface ApiResponse<T> {
  Success: boolean;
  Status: number;
  Message: string;
  Data: T;
}

export interface EspecificacionTecnica {
  id: number;
  descripcion: string;
  cantidad: number;
  valor_unitario: number;
  valor_total: number;
  contrato_general_id?: ReferenciaCrud;
}

/** documento_contrato es polimórfico: entidad_tipo + entidad_id (contrato_general, poliza o acta_inicio). */
export interface DocumentoContrato {
  entidad_tipo: 'contrato_general' | 'poliza' | 'acta_inicio';
  entidad_id: number;
  tipo_documento_id: number;
  usuario_id?: number;
  usuario_rol?: string;
  documento_id: number;
  documento_enlace: string;
}

export interface ParametroListResponse {
  Data: ParametroResponse[];
  Message: string;
  Status: string;
  Success: boolean;
}

export interface ParametroResponse {
  Id: number;
  Nombre: string;
  Descripcion?: string;
  CodigoAbreviacion?: string;
  Activo?: boolean;
  ParametroPadreId?: ParametroResponse; 
}

/** DTO para crear/actualizar un amparo en gestion_contractual_crud (amparos-polizas). */
export interface AmparoPolizaDto {
  id?: number;
  contrato_general_id: number;
  amparo_id: number;
  poliza_id?: number | null;
  tipo_valor_amparo_id?: number;
  suficiencia?: number;
  valor?: number;
  descripcion?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
  activo?: boolean;
}

/** Fila de amparos-polizas tal como la devuelve el CRUD (numéricos como string). */
export interface AmparoPoliza {
  id: number;
  contrato_general_id: number;
  poliza_id: number | null;
  amparo_id: number;
  tipo_valor_amparo_id: number;
  suficiencia: string | number;
  valor: string | number | null;
  descripcion: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  activo: boolean;
  fecha_creacion?: string;
  fecha_modificacion?: string;
}

/** @deprecated usar AmparoPolizaDto */
export type AmparoResponse = AmparoPolizaDto;

export interface Poliza {
  id: number;
  contrato_general_id: number;
  numero_poliza: string | null;
  entidad_aseguradora_id: number | null;
  descripcion: string | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  fecha_expedicion: string | null;
  fecha_aprobacion: string | null;
  usuario_id?: number | null;
  usuario_legado?: string | null;
  activo: boolean;
  fecha_creacion?: string;
  fecha_modificacion?: string;
}

export interface SimpleItem {
  Id: number;
  Nombre: string;
}

export interface NestedItem {
  LugarHijoId: {
    Id: number;
    Nombre: string;
  };
}

export interface DependenciaItem {
  id: number;
  nombre: string;
}

export interface CDPData {
  vigencia: string;
  numero_necesidad: string;
  estado_necesidad: string;
  numero_disponibilidad: string;
  estadocdp: string;
  nombre_dependencia: string;
  id_necesidad: string;
}

export interface OrdenadorContratoData {
  tercero_id?: number | null;
  ordenador_argo_id: number | null;
  ordenador_sicapital_id?: number;
  resolucion?: string;
  documento_identidad?: string;
  cargo_id?: number;
  contrato_general_id?: ReferenciaCrud;
}

export interface CDPItem {
  Id: string;
  Nombre: string;
}

export interface SupervisorResponse {
  Success: boolean;
  Status: number;
  Message: string;
  Data: SupervisorData[];
}

export interface SupervisorData {
  dependencia_supervisor: string;
  estado: string;
  fecha_inicio: string;
  fecha_fin: string;
  cargo_id: string;
  documento: string;
  cargo: string;
  nombre: string;
  digito_verificacion: string;
  sede_supervisor: string;
}

export interface SupervisorToSave {
  id?: number;
  supervisor_id?: number;
  // Columnas de legado: el MF las lee, pero no las escribe.
  sede_legado?: string;
  dependencia_legado?: string;
  cargo_legado?: string;
  cargo_id?: number;
  documento?: number;
  digito_verificacion: number | null;
  dependencia_id: number | null;
  contrato_general_id: ReferenciaCrud;
}

export interface Proveedor {
  id_proveedor: string;
  ciudad_expedicion_documento: string;
  id_ciudad_contacto: string;
  direccion: string;
  numero_documento: string;
  nombre_estado: string;
  numero_cuenta_bancaria: string;
  id_estado: string;
  nombre_completo_proveedor: string;
  ciudad_contacto: string;
  web: string;
  fecha_registro: string;
  correo: string;
  id_entidad_bancaria: string;
  tipo_persona: string;
  tipo_persona_id: number;
  tipo_cuenta_bancaria: string;
  fecha_ultima_modificacion: string;
  contratos: Contrato[];
}

export interface Representante {
  segundo_apellido: string;
  tipo_documento: string;
  ciudad_expedicion_documento: string;
  genero: string;
  numero_documento: string;
  primer_apellido: string;
  segundo_nombre: string;
  digito_verificacion: string;
  id_tipo_documento: string;
  id_ciudad_expedicion_documento: string;
  primer_nombre: string;
  id_proveedor_juridico: string;
}

export interface DatosContratista {
  proveedor: Proveedor;
  representante?: Representante;
  contratos: Contrato[];
}

export interface ProveedorObject {
  tipo: string;
  nombre: string;
  documento: string;
  ciudad_contacto: string;
  direccion: string;
  correo: string;
  lugar_expedicion?: string;
  representante_legal?: string;
  documento_rl?: string;
  lugar_expedicion_rl?: string;
  contratos?: Contrato[];
  ultimoContrato?: {
    tipo: string;
    estado: string;
    numero: string;
    vigencia: string;
  };
}

interface TipoContrato {
  id: string;
  nombre: string;
}

interface ContratoEstado {
  id: string;
  nombre: string;
}

interface Contrato {
  tipo_contrato: TipoContrato;
  estado_contrato: ContratoEstado;
}

export interface ContratistaResponse {
  id: string;
  numero_documento: string;
  tipo_persona_id: number;
  activo: boolean;
  fecha_creacion: string;
  fecha_modificacion: string | null;
  contrato_general_id: number;
}

/** Sobre que responde minuta_contractual_mid en GET minutas/contratos/{id}. */
export interface RespuestaMinuta {
  Success: boolean;
  Status: number;
  Message: string;
  /** PDF en base64; solo llega con Status 200. */
  Data?: string;
}

export type TipoErrorMinuta =
  | 'parametro'
  | 'no-encontrado'
  | 'sin-plantilla'
  | 'faltan-datos'
  | 'servicio'
  | 'interno'
  | 'invalida'
  | 'conexion'
  | 'registro';

/** Error de la minuta ya interpretado, con el mensaje para el usuario. */
export interface ErrorMinuta {
  /** Status del cuerpo o código HTTP; null si no hubo respuesta. */
  status: number | null;
  tipo: TipoErrorMinuta;
  mensaje: string;
  reintentable: boolean;
  /** Campos faltantes tal como los nombra la minuta (p. ej. 'ordenador'). */
  faltantes?: string[];
  /** Servicio que no respondió, tomado del Message (p. ej. 'plantillas_mid'). */
  servicio?: string;
}
