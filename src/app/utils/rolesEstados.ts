import { environment } from 'src/environments/environment';

const generarEstado = (
  accion: string,
  confirmacion: string,
  enviado: string,
  requiereArchivo: boolean = false
) => ({
  accion,
  confirmacion,
  enviado,
  requiereArchivo,
});

const textos = {
  // Prototipo (Rectoría, firmas en paralelo): el jefe envía a firma de las dos partes.
  JEFE_RECTORIA_APROBAR: generarEstado(
    'Aprobar y Enviar a Firma',
    '¿Está seguro(a) de aprobar el contrato y enviarlo a firma del ordenador del gasto y del contratista?',
    'El contrato fue enviado a firma del ordenador del gasto y del contratista',
    false
  ),
  // Prototipo: aprobado (o sin aprobación) sin el envío a firma (falló el segundo paso).
  JEFE_RECTORIA_ENVIAR_A_FIRMA: generarEstado(
    'Enviar a Firma',
    '¿Está seguro(a) de enviar el contrato a firma del ordenador del gasto y del contratista?',
    'El contrato fue enviado a firma del ordenador del gasto y del contratista',
    false
  ),
  // Rectoría: el ordenador o el contratista que tomó el contrato carga su firma (C11, C13).
  // Si la otra parte ya firmó, el MID registra MINUTA_APROBADA (C17) en la misma solicitud.
  FIRMA_RECTORIA: generarEstado(
    'Firmar Contrato',
    '¿Está seguro(a) de firmar el contrato?',
    'Su firma quedó registrada en el contrato',
    true
  ),
  PROVEEDOR: generarEstado(
    'Firmar y Enviar',
    '¿Está seguro(a) de firmar y enviar contrato?',
    'El contrato fue enviado exitosamente',
    true
  ),
  // IDEXUD (matriz v5). E4+E6: el supervisor aprueba la minuta y la envía a firma del contratista.
  SUPERVISOR_APROBAR: generarEstado(
    'Aprobar y enviar para firmar',
    '¿Está seguro(a) de aprobar la minuta y enviarla a firma del contratista?',
    'El contrato fue enviado a firma del contratista',
    false
  ),
  // Aprobado por el supervisor sin el envío a firma (falló E6).
  SUPERVISOR_ENVIAR_A_FIRMA: generarEstado(
    'Enviar para firmar',
    '¿Está seguro(a) de enviar la minuta a firma del contratista?',
    'El contrato fue enviado a firma del contratista',
    false
  ),
  // E10+E12: la minuta fue firmada correctamente y pasa a revisión del abogado(a).
  SUPERVISOR_APROBAR_FIRMADA: generarEstado(
    'Aprobar y enviar al abogado(a)',
    '¿Confirma que la minuta fue firmada correctamente y desea enviarla a revisión del abogado(a)?',
    'El contrato fue enviado a revisión del abogado(a)',
    false
  ),
  // Minuta firmada aprobada sin el envío al abogado(a) (falló E12).
  SUPERVISOR_ENVIAR_A_ABOGADO: generarEstado(
    'Enviar al abogado(a)',
    '¿Está seguro(a) de enviar la minuta firmada a revisión del abogado(a)?',
    'El contrato fue enviado a revisión del abogado(a)',
    false
  ),
  // E13+E15: la minuta no requiere modificaciones y pasa a revisión y firma del jefe.
  ABOGADO_IDEXUD_APROBAR: generarEstado(
    'Aprobar y enviar al jefe',
    '¿Confirma que la minuta firmada no requiere modificaciones y desea enviarla a revisión y firma del jefe de la Oficina de Extensión?',
    'El contrato fue enviado al jefe de la Oficina de Extensión',
    false
  ),
  // Aprobado por el abogado(a) sin el envío al jefe (falló E15).
  ABOGADO_IDEXUD_ENVIAR_A_JEFE: generarEstado(
    'Enviar al jefe',
    '¿Está seguro(a) de enviar la minuta a revisión y firma del jefe de la Oficina de Extensión?',
    'El contrato fue enviado al jefe de la Oficina de Extensión',
    false
  ),
  // E16+E18: el jefe aprueba y firma; con las dos firmas la minuta queda aprobada.
  JEFE_IDEXUD_FIRMAR: generarEstado(
    'Aprobar y Firmar',
    '¿Está seguro(a) de aprobar y firmar la minuta?',
    'La minuta fue aprobada',
    true
  ),
};

// Configuración de mensajes por rol y estado
export const textosMensaje: any = {
  [environment.UNIDADES_EJECUTORAS.RECTORIA]: {
    JEFE_CONTRATACION_RECTOR: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_RECTORIA_APROBAR,
      [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: textos.JEFE_RECTORIA_ENVIAR_A_FIRMA,
      // Sin aprobación del jefe y sin envío a firma (falló C8).
      [environment.ESTADOS_INTERNOS.ENVIADO_SIN_APROBACION]: textos.JEFE_RECTORIA_ENVIAR_A_FIRMA,
    },
    ORDENADOR_DEL_GASTO: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: textos.FIRMA_RECTORIA,
    },
    PROVEEDOR: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.FIRMA_RECTORIA,
    },
  },
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    // EN_REVISION_SUPERVISOR y APROBADO_SUPERVISOR se usan en POR SUSCRIBIR y en SUSCRITO: el
    // texto depende del tramo (tramoDelHistorial en maquina-estados.ts).
    SUPERVISOR: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_SUPERVISOR]: {
        porSuscribir: textos.SUPERVISOR_APROBAR,
        suscrito: textos.SUPERVISOR_APROBAR_FIRMADA,
      },
      [environment.ESTADOS_INTERNOS.APROBADO_SUPERVISOR]: {
        porSuscribir: textos.SUPERVISOR_ENVIAR_A_FIRMA,
        suscrito: textos.SUPERVISOR_ENVIAR_A_ABOGADO,
      },
    },
    PROVEEDOR: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR,
    },
    ABOGADO_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO]: textos.ABOGADO_IDEXUD_APROBAR,
      [environment.ESTADOS_INTERNOS.APROBADO_ABOGADO]: textos.ABOGADO_IDEXUD_ENVIAR_A_JEFE,
    },
    JEFE_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_IDEXUD_FIRMAR,
    },
  },
};

// Orden de las etapas internas por unidad para el tablero (#427). El flujo de aprobación
// (quién actúa y a qué estado pasa) sale de la máquina de estados (maquina-estados.ts).
export const flujoEstados: any = {
  [environment.UNIDADES_EJECUTORAS.RECTORIA]: {
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      environment.ESTADOS_INTERNOS.APROBADO_JEFE, //Estado automático
      environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR,
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [
      environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR, //Estado automático
      environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA,
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: [
      environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA, //Estado automático
      environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS,
    ],
  },
  // IDEXUD (matriz v5): EN_REVISION_SUPERVISOR se repite en SUSCRITO, donde le siguen
  // APROBADO_SUPERVISOR y EN_REVISION_ABOGADO. El catálogo del tablero está en ETAPAS_TABLERO.
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    [environment.ESTADOS_INTERNOS.EN_REVISION_SUPERVISOR]: [
      environment.ESTADOS_INTERNOS.APROBADO_SUPERVISOR, //Estado automático
      environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA,
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: [
      environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA, //Estado automático
      environment.ESTADOS_INTERNOS.EN_REVISION_SUPERVISOR,
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO]: [
      environment.ESTADOS_INTERNOS.APROBADO_ABOGADO, //Estado automático
      environment.ESTADOS_INTERNOS.EN_REVISION_JEFE,
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      environment.ESTADOS_INTERNOS.FIRMADO_JEFE, //Estado automático
      environment.ESTADOS_INTERNOS.MINUTA_APROBADA,
    ],
  },
};
