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

// Configuración del rol por estado
export const rolPorEstado: any = {
  [environment.ESTADOS_INTERNOS.BORRADOR]: [
    'ABOGADO_CONTRATACION_RECTOR',
    'ABOGADO_CONTRATACION_IDEXUD',
    'ABOGADO_UND_01',
    'ABOGADO_UND_02',
  ],
  [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: [
    'JEFE_CONTRATACION_RECTOR',
    'JEFE_CONTRATACION_IDEXUD',
  ],
  [environment.ESTADOS_INTERNOS.EN_REVISION_ORDENADOR]: ['ORDENADOR_DEL_GASTO'],
  [environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR]: ['ORDENADOR_DEL_GASTO'],
  [environment.ESTADOS_INTERNOS.EN_FIRMA_CONTRATISTA]: ['PROVEEDOR', 'CONTRATISTA'],
};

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
};

// Configuración de mensajes por rol y estado
export const textosMensaje: any = {
  [environment.UNIDADES_EJECUTORAS.RECTORIA]: {
    JEFE_CONTRATACION_RECTOR: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
    },
    JEFE_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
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
    JEFE_CONTRATACION_RECTOR: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
    },
    JEFE_CONTRATACION_IDEXUD: {
      [environment.ESTADOS_INTERNOS.EN_REVISION_JEFE]: textos.JEFE_CONTRATACION,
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

// Configuración de estados a registrar cuando se apruebe un contrato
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

export interface TransicionAutomaticaPendiente {
  estadoOrigen: number;
  estadoAutomatico: number;
  estadoDestino: number;
}

/**
 * Si el contrato quedó en un estado automático intermedio (por ejemplo, tras
 * recargar la página cuando el primer POST registró el estado automático y el
 * segundo POST falló), devuelve el estado origen que inició el paso y el
 * segundo estado pendiente por registrar.
 */
export function resolverTransicionPendiente(
  unidadEjecutoraId: number,
  estadoInternoActual: number
): TransicionAutomaticaPendiente | null {
  const flujosUnidad = flujoEstados[unidadEjecutoraId];
  if (!flujosUnidad || !estadoInternoActual) return null;

  for (const [origenKey, par] of Object.entries(flujosUnidad)) {
    const [estadoAutomatico, estadoDestino] = par as [number, number];
    if (estadoAutomatico === Number(estadoInternoActual)) {
      return {
        estadoOrigen: Number(origenKey),
        estadoAutomatico,
        estadoDestino,
      };
    }
  }
  return null;
}
