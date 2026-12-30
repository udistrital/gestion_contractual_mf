import { environment } from 'src/environments/environment';

export const accionesPorRolYEstado: {
  [rol: string]: { [estado: number]: string[] };
} = {
  ABOGADO_CONTRATACION_RECTOR: {
    //ABOGADO_CONTRATACION_RECTOR
    [environment.ESTADOS_INTERNOS.BORRADOR]: [
      'Editar Contrato',
      'Enviar Aprobación Jefe OC',
      'Declinar',
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.ENVIADO_SIN_APROBACION]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    // Prototipo: esperando que el ordenador o el contratista tome el contrato para firma.
    [environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    // Rectoría: las partes firman (C11–C17); antes de la firma del ordenador el abogado(a) puede rechazar (#456).
    [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: [
      'Rechazar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: [
      'Ver Contrato',
      'Ver Detalle',
    ],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: [
      'Editar Contrato',
      'Enviar Aprobación Jefe OC',
      'Ver Historial',
      'Declinar',
    ],
    [environment.ESTADOS_INTERNOS.DECLINADO]: [
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
  },
  ABOGADO_CONTRATACION_IDEXUD: {
    //ABOGADO_CONTRATACION_IDEXUD
    [environment.ESTADOS_INTERNOS.BORRADOR]: [
      'Editar Contrato',
      'Enviar Revisión Supervisor',
      'Declinar',
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: [
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    // Turno del abogado (a): revisa la minuta firmada (E13, E14) y la envía al jefe (E15).
    [environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.APROBADO_ABOGADO]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: [
      'Ver Contrato',
      'Ver Detalle',
    ],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: [
      'Editar Contrato',
      'Enviar Revisión Supervisor',
      'Ver Historial',
      'Declinar',
    ],
    [environment.ESTADOS_INTERNOS.DECLINADO]: [
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
  },
  JEFE_CONTRATACION_RECTOR: {
    //JEFE_CONTRATACION_RECTOR
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    // Continuar sin aprobación: se muestra solo si la máquina de estados lo permite.
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: ['Revisar Contrato', 'Continuar sin Aprobación'],
    // Aprobado sin envío al ordenador (falló el segundo paso): lo completa desde la revisión.
    [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: ['Revisar Contrato'],
    // Sin aprobación y sin envío a firma (falló C8): lo completa desde la revisión.
    [environment.ESTADOS_INTERNOS.ENVIADO_SIN_APROBACION]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES]: ['Rechazar Contrato', 'Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['Rechazar Contrato', 'Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Rechazar Contrato', 'Ver Documentos'],
    [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: ['Rechazar Contrato', 'Ver Documentos'],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  JEFE_CONTRATACION_IDEXUD: {
    //JEFE_CONTRATACION_RECTOR
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  SUPERVISOR: {
    //SUPERVISOR (IDEXUD): revisa la minuta en POR SUSCRIBIR y valida la firma en SUSCRITO.
    [environment.ESTADOS_INTERNOS.EN_REVISION_SUPERVISOR]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.APROBADO_SUPERVISOR]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_VALIDACION_FIRMA_SUPERVISOR]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.VALIDADA_SUPERVISOR]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
  },
  ORDENADOR_DEL_GASTO: {
    //ORDENADOR DEL GASTO
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['Revisar Contrato'],
    // Rectoría: la primera parte que toma el contrato lo bloquea para la otra (C9, C10).
    [environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES]: ['Tomar para Firma', 'Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Ver Documentos'],
    // Rectoría: firmó primero el contratista; el ordenador lo toma para su firma (C16).
    // La máquina de estados filtra la acción en IDEXUD.
    [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: [
      'Tomar para Firma',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  PROVEEDOR: {
    //CONTRATISTA / PROVEEDOR
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [],
    // Rectoría: la primera parte que toma el contrato lo bloquea para la otra (C9, C10).
    [environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES]: ['Tomar para Firma', 'Ver Documentos'],
    // Rectoría: firmó primero el ordenador; el contratista lo toma para su firma (C15).
    // La máquina de estados filtra la acción en IDEXUD.
    [environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR]: [
      'Tomar para Firma',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: ['Ver Documentos'],
    // IDEXUD (E20): el contratista puede declinar el trámite rechazado. La máquina de estados
    // filtra la acción en Rectoría.
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Declinar', 'Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  CONTRATISTA: {
    //CONTRATISTA
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.MINUTA_APROBADA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  ADMIN_ARGO: {},
};
