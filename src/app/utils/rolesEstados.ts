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
  ORDENADOR: generarEstado(
    'Firmar y Enviar a Contratista',
    '¿Está seguro(a) de firmar y enviar el contrato al contratista?',
    'El contrato fue enviado al contratista',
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
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
    },
    ABOGADO_CONTRATACION_RECTOR: {
      [environment.ESTADOS_INTERNOS.FIRMADO_CONTRATISTA]: textos.ABOGADO_REVISION_FIRMADO,
    },
    ORDENADOR_DEL_GASTO: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: textos.ORDENADOR,
    },
    PROVEEDOR: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR,
    },
    CONTRATISTA: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR,
    },
  },
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: {
    JEFE_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
    },
    ABOGADO_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR]: textos.ABOGADO_REVISION_FIRMADO,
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
    CONTRATISTA: {
      [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: textos.PROVEEDOR,
    },
  },
};
