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
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: [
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
    // Turno del abogado (a): revisa el contrato firmado por las partes y la póliza.
    [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    // Ajuste solicitado por el abogado (a): lo envía de nuevo a firma del contratista.
    [environment.ESTADOS_INTERNOS.AJUSTE_CONTRATISTA]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: [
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
      'Enviar Revisión Proyecto',
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: [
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
    // Turno del abogado (a): revisa la minuta, la póliza y el RUT (E10, E12, E13).
    [environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: [
      'Ver Contrato',
      'Ver Detalle',
    ],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: [
      'Editar Contrato',
      'Enviar Revisión Proyecto',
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
    // Continuar sin aprobación (#437): se muestra solo si la máquina de estados lo permite.
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: ['Revisar Contrato', 'Continuar sin Aprobación'],
    // Aprobado sin envío al ordenador (falló el segundo paso): lo completa desde la revisión.
    [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: ['Revisar Contrato'],
    // Sin aprobación y sin envío al ordenador (falló C16, #437): lo completa desde la revisión.
    [environment.ESTADOS_INTERNOS.SIN_APROBACION_JEFE]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  JEFE_CONTRATACION_IDEXUD: {
    //JEFE_CONTRATACION_RECTOR
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  ORDENADOR_DEL_GASTO: {
    //ORDENADOR DEL GASTO
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['Revisar Contrato'],
    // Rectoría: firmado sin envío al contratista (falló el segundo paso). En IDEXUD es turno
    // del abogado(a) y la acción se filtra por la máquina de estados.
    [environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  PROVEEDOR: {
    //CONTRATISTA / PROVEEDOR
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  CONTRATISTA: {
    //CONTRATISTA
    [environment.ESTADOS_INTERNOS.BORRADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['Revisar Contrato'],
    [environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.RECHAZADO]: ['Ver Documentos'],
    [environment.ESTADOS_INTERNOS.DECLINADO]: ['Ver Documentos'],
  },
  RESPONSABLE_PROYECTO_IDEXUD: {
    //RESPONSABLE DEL PROYECTO (IDEXUD)
    [environment.ESTADOS_INTERNOS.EN_REVISION_PROYECTO]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.APROBADO_PROYECTO]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
    [environment.ESTADOS_INTERNOS.AJUSTE_DOCUMENTOS]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
  },
  FINANCIERA_CONTRATACION_IDEXUD: {
    //ÁREA FINANCIERA (IDEXUD)
    [environment.ESTADOS_INTERNOS.EN_REVISION_FINANCIERA]: [
      'Revisar Contrato',
      'Ver Contrato',
      'Ver Detalle',
      'Ver Historial',
    ],
  },
  ADMIN_ARGO: {},
};
