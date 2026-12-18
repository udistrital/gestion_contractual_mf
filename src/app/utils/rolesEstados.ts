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
  JEFE_CONTRATACION: generarEstado(
    'Aprobar y Enviar a Ordenador',
    '¿Está seguro(a) de aprobar y enviar el contrato al ordenador?',
    'El contrato fue enviado al ordenador',
    false
  ),
  // Aprobado por el jefe sin el envío al ordenador (falló el segundo paso).
  JEFE_ENVIAR_A_ORDENADOR: generarEstado(
    'Enviar a Ordenador',
    '¿Está seguro(a) de enviar el contrato al ordenador?',
    'El contrato fue enviado al ordenador',
    false
  ),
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
  ORDENADOR_IDEXUD_EN_REVISION: generarEstado(
    'Enviar a Contratista',
    '¿Está seguro(a) de enviar el contrato al contratista?',
    'El contrato fue enviado al contratista',
    false
  ),
  ORDENADOR_IDEXUD_EN_FIRMA: generarEstado(
    'Firmar y Enviar a Abogado(a)',
    '¿Está seguro(a) de firmar y enviar el contrato al abogado(a)?',
    'El contrato fue enviado al abogado(a)',
    true
  ),
  PROVEEDOR: generarEstado(
    'Firmar y Enviar',
    '¿Está seguro(a) de firmar y enviar contrato?',
    'El contrato fue enviado exitosamente',
    true
  ),
  // Retorno tras el ajuste (IDEXUD, E16): el contrato vuelve a la firma del contratista.
  ABOGADO_ENVIAR_TRAS_AJUSTE: generarEstado(
    'Enviar a firma del contratista',
    '¿Está seguro(a) de enviar el contrato ajustado a firma del contratista?',
    'El contrato fue enviado a firma del contratista',
    false
  ),
  // «No» a «¿Requiere alguna modificación?» sobre el contrato firmado por las partes.
  ABOGADO_REVISION_FIRMADO: generarEstado(
    'Aprobar sin modificaciones',
    '¿Confirma que el contrato firmado por las partes y la póliza no requieren modificación?',
    'Se registraron las firmas completas del contrato',
    false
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
    JEFE_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
      [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: textos.JEFE_ENVIAR_A_ORDENADOR,
    },
    ORDENADOR_DEL_GASTO: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]:
        textos.ORDENADOR_IDEXUD_EN_REVISION,
      [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]:
        textos.ORDENADOR_IDEXUD_EN_FIRMA,
    },
    PROVEEDOR: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR,
    },
    ABOGADO_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR]: textos.ABOGADO_REVISION_FIRMADO,
      [environment.ESTADOS_INTERNOS.AJUSTE_CONTRATISTA]: textos.ABOGADO_ENVIAR_TRAS_AJUSTE,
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
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      environment.ESTADOS_INTERNOS.APROBADO_JEFE, //Estado automático
      environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR,
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: [
      environment.ESTADOS_INTERNOS.REVISADO_ORDENADOR, //Estado automático
      environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA,
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: [
      environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA, //Estado automático
      environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR,
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: [
      environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR, //Estado automático
      environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS,
    ],
  },
};
