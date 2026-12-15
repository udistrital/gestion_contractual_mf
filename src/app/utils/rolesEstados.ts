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
  ORDENADOR: generarEstado(
    'Firmar y Enviar a Contratista',
    '¿Está seguro(a) de firmar y enviar el contrato al contratista?',
    'El contrato fue enviado al contratista',
    true
  ),
  // Firmado por el ordenador sin el envío al contratista (falló el segundo paso).
  ORDENADOR_ENVIAR_A_CONTRATISTA: generarEstado(
    'Enviar a Contratista',
    '¿Está seguro(a) de enviar el contrato al contratista?',
    'El contrato fue enviado al contratista',
    false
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
  // Retorno tras el ajuste (C14/E16): el contrato vuelve a la firma del contratista.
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
  // IDEXUD (matriz E1–E18)
  RESPONSABLE_PROYECTO_REVISION: generarEstado(
    'Aprobar minuta',
    '¿Confirma que la minuta no tiene correcciones?',
    'La minuta fue aprobada',
    false
  ),
  RESPONSABLE_PROYECTO_ENVIAR_A_CONTRATISTA: generarEstado(
    'Enviar a firma del contratista junto póliza',
    '¿Está seguro(a) de enviar la minuta y la póliza a firma del contratista?',
    'El contrato fue enviado a firma del contratista',
    false
  ),
  RESPONSABLE_PROYECTO_ENVIAR_A_ABOGADO: generarEstado(
    'Enviar minuta, póliza y RUT al abogado(a)',
    '¿Está seguro(a) de enviar la minuta, la póliza y el RUT al abogado(a)?',
    'El contrato fue enviado al abogado(a)',
    false
  ),
  PROVEEDOR_IDEXUD: generarEstado(
    'Firmar y Enviar al proyecto',
    '¿Está seguro(a) de firmar y enviar la minuta y la póliza al proyecto?',
    'El contrato fue enviado al proyecto',
    true
  ),
  ABOGADO_ENVIAR_A_FINANCIERA: generarEstado(
    'Enviar al área financiera',
    '¿Confirma que la documentación no requiere modificación y que la póliza fue registrada?',
    'El contrato fue enviado al área financiera',
    false
  ),
  FINANCIERA_ENVIAR_A_JEFE: generarEstado(
    'Enviar para revisión y firma del jefe',
    '¿Está seguro(a) de enviar el contrato para revisión y firma del jefe de la oficina de extensión?',
    'El contrato fue enviado al jefe de la oficina de extensión',
    false
  ),
  JEFE_IDEXUD_REVISION: generarEstado(
    'Aprobar',
    '¿Confirma que los documentos son correctos?',
    'El contrato fue aprobado',
    false
  ),
  JEFE_IDEXUD_FIRMA_RP: generarEstado(
    'Firmar y enviar RP al abogado(a)',
    '¿Está seguro(a) de firmar y enviar el RP al abogado(a) responsable?',
    'Se registraron las firmas completas del contrato',
    false
  ),
};

// Configuración de mensajes por rol y estado
export const textosMensaje: any = {
  [environment.UNIDADES_EJECUTORAS.RECTORIA]: {
    JEFE_CONTRATACION_RECTOR: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
      [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: textos.JEFE_ENVIAR_A_ORDENADOR,
      // Sin aprobación del jefe y sin envío al ordenador (falló C16, #437).
      [environment.ESTADOS_INTERNOS.SIN_APROBACION_JEFE]: textos.JEFE_ENVIAR_A_ORDENADOR,
    },
    ORDENADOR_DEL_GASTO: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: textos.ORDENADOR,
      [environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR]: textos.ORDENADOR_ENVIAR_A_CONTRATISTA,
    },
    PROVEEDOR: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR,
    },
    ABOGADO_CONTRATACION_RECTOR: {
      [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: textos.ABOGADO_REVISION_FIRMADO,
      [environment.ESTADOS_INTERNOS.AJUSTE_CONTRATISTA]: textos.ABOGADO_ENVIAR_TRAS_AJUSTE,
    },
  },
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    ABOGADO_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO]: textos.ABOGADO_ENVIAR_A_FINANCIERA,
    },
    RESPONSABLE_PROYECTO_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_PROYECTO]: textos.RESPONSABLE_PROYECTO_REVISION,
      [environment.ESTADOS_INTERNOS.APROBADO_PROYECTO]:
        textos.RESPONSABLE_PROYECTO_ENVIAR_A_CONTRATISTA,
      [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: textos.RESPONSABLE_PROYECTO_ENVIAR_A_ABOGADO,
      [environment.ESTADOS_INTERNOS.AJUSTE_DOCUMENTOS]: textos.RESPONSABLE_PROYECTO_ENVIAR_A_ABOGADO,
    },
    PROVEEDOR: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR_IDEXUD,
    },
    FINANCIERA_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_FINANCIERA]: textos.FINANCIERA_ENVIAR_A_JEFE,
    },
    JEFE_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_IDEXUD_REVISION,
      [environment.ESTADOS_INTERNOS.APROBADO_JEFE]: textos.JEFE_IDEXUD_FIRMA_RP,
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
  // IDEXUD: inicia en EN_REVISION_PROYECTO y POR SUSCRIBIR llega hasta FIRMADO_CONTRATISTA.
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    [environment.ESTADOS_INTERNOS.EN_REVISION_PROYECTO]: [
      environment.ESTADOS_INTERNOS.APROBADO_PROYECTO,
      environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA,
    ],
    [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: [
      environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA,
      environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO,
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_ABOGADO]: [
      environment.ESTADOS_INTERNOS.EN_REVISION_FINANCIERA,
      environment.ESTADOS_INTERNOS.EN_REVISION_JEFE,
    ],
    [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
      environment.ESTADOS_INTERNOS.APROBADO_JEFE,
      environment.ESTADOS_INTERNOS.FIRMAS_COMPLETAS,
    ],
  },
};
