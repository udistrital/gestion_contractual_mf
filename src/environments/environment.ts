export const environment = {
  production: false,
  MOSTRAR_SELECTOR_ROL: false,
  PARAMETROS_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/parametros/v1/',
  UBICACION_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/ubicaciones_crud/v2/',
  PROVEEDORES_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/proveedores_mid/',
  CDPS_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/presupuesto_contractual_mid/',
  CLAUSULAS_PARAGRAFOS_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/clausulas_paragrafos_crud/',
  GESTION_CONTRACTUAL_CRUD_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/gestion_contractual_crud/v1/',
  GESTION_CONTRACTUAL_MID_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/gestion_contractual_mid/',
  MINUTA_CONTRACTUAL_MID_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/minuta_contractual_mid/',
  GESTOR_DOCUMENTAL_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/gestor_documental_mid/v1/',
  ORDENADORES_SUPERVISORES_CONTRATACION_MID_SERVICE:
    'https://autenticacion.portaloas.udistrital.edu.co/apioas/ordenador_supervisor_mid/v1/',

  TERCEROS_CRUD: "https://autenticacion.portaloas.udistrital.edu.co/apioas/terceros_crud/v1/",

  TIPO_COMPROMISO_ID: 111,
  TIPO_CONTRATO_ID: 112,
  PERFIL_CONTRATISTA_ID: 113,
  TIPOLOGIA_ESPECIFICA_ID: 114,
  MODALIDAD_SELECCION_ID: 115,
  REGIMEN_CONTRATACION_ID: 116,
  PROCEDIMIENTO_ID: 117,
  AMPARO_ID: 118,
  TIPO_CONTROL_ID: 119,
  CLASE_CONTRATISTA_ID: 120,
  VIGENCIA_ID: 121,
  TIPO_MONEDA: 122,
  TIPO_GASTO_ID: 123,
  ORIGEN_RECURSOS_ID: 124,
  ORIGEN_PRESUPUESTO_ID: 125,
  TEMA_GASTO_ID: 126,
  MEDIO_PAGO_ID: 127,
  TIPO_PERSONA_ID: 132,
  ENUMERACION_CLAUSULAS_ID: 135,
  TIPO_ESTADO_ID: 137,
  TIPO_ESTADO_INTERNO_ID: 141,
  UNIDAD_EJECUCION_ID: 7,
  ORDEN_ID: 6534,
  CONTRATO_ID: 6535,
  CONVENIO_ID: 6536,
  CONTRATO_PSPAG_ID: 6546,
  PESO_COLOMBIANO_ID: 6634,
  AMPARO_CREC_ID: 6609,
  SUFICIENCIA_SMLV_ID: 6708,
  SUFICIENCIA_PORCENTAJE_ID: 6709,
  ESPECIFICACIONES_ENLACE_XLSX: '1ba7157c-a172-46c7-8cc0-caea368bdc38',

  UNIDAD_EJECUTORA_ID: 146,
  UNIDADES_EJECUTORAS: {
    RECTORIA: 6818,
    IDEXUD: 6819,
  },

  ESTADO_CONTRATO_ENEJECUCION: 'EN EJECUCION',
  ESTADO_CONTRATO_SUSCRITO: 'SUSCRITO',
  ESTADO_CONTRATO_PORSUSCRIBIR: 'POR SUSCRIBIR',
  ESTADO_CONTRATO_LEGALIZADO: 'LEGALIZADO',
  ESTADOS_GENERALES: {
    POR_SUSCRIBIR: 6773,
    SUSCRITO: 6774,
    EN_EJECUCION: 6777,
    LEGALIZADO: 6776,
    DECLINADO: 6775,
  },
  ESTADOS_INTERNOS: {
    BORRADOR: 6799,
    EN_REVISION_JEFE: 6800,
    APROBADO_JEFE: 6809,
    // Rectoría: el jefe no da su visto bueno y el contrato continúa (#437). No es una aprobación.
    // TODO(#437): reemplazar por el id del parámetro cuando Parámetros lo cree (nombre propuesto)
    ENVIADO_SIN_APROBACION: 0,
    // Rectoría: ordenador y contratista firman en paralelo; cada uno toma el contrato para firma.
    // TODO(#437): reemplazar por el id del parámetro cuando Parámetros lo cree (nombre propuesto)
    EN_REVISION_CONTRAPARTES: 0,
    // Rectoría: fin de la máquina cuando firman las dos partes (C17).
    // TODO(#437): reemplazar por el id del parámetro cuando Parámetros lo cree (nombre propuesto)
    MINUTA_APROBADA: 0,
    EN_REVISION_ORDENADOR: 6821, // IDEXUD
    REVISADO_ORDENADOR: 6822, // IDEXUD. APROBADO_ORDENADOR en los diagramas de estados
    EN_FIRMA_ORDENADOR: 6801,
    FIRMADO_ORDENADOR: 6808,
    EN_FIRMA_CONTRATISTA: 6802,
    FIRMADO_CONTRATISTA: 6804,
    // TODO(#411): reemplazar por el id del parámetro cuando Parámetros lo cree (nombre propuesto)
    AJUSTE_CONTRATISTA: 0,
    FIRMAS_COMPLETAS: 6817,
    RECHAZADO: 6803,
    DECLINADO: 6807,
  },

  TIPO_DOCUMENTO_ID_PARAMETROS: {
    MINUTA: 6805,
    // TODO(#360): reemplazar por el id del parámetro del acta de aprobación de
    // póliza cuando exista (el tipo 133 solo tiene Minuta y Documentos precontractuales)
    ACTA_APROBACION_POLIZA: 176,
    DOCUMENTOS_PRECONTRACTUALES: 6716,
    // TODO(#359): reemplazar por el id del parámetro del acta de inicio cuando
    // exista (el tipo 133 solo tiene Minuta y Documentos precontractuales)
    ACTA_INICIO: 175,
  },
  TIPO_DOCUMENTO_ID_GESTOR_DOCUMENTAL: {
    PLANTILLAS_XLSX: 183,
    MINUTAS: 174,
    ACTAS_DE_INICIO: 175,
    POLIZAS: 176,
    DOCUMENTOS_PRECONTRACTUALES: 177,
  },
};
