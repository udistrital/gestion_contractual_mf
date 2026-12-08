/**
 * Texto de la cláusula de plazo por tipo de contrato, tal como está en las
 * plantillas oficiales de Rectoría (definido por el analista, daily del 1/12,
 * udistrital/argo_documentacion#418).
 *
 * {{plazo_ejecucion}} es el plazo con su unidad (por ejemplo "6 MESES"): la
 * minuta lo resuelve así en minuta_contractual_mid y la vista previa del MF
 * con formatearPlazo(). Por eso los textos no traen la unidad fija.
 */
export type GrupoPlazo = 'a' | 'b' | 'c';

export const TEXTO_PLAZO: Readonly<Record<GrupoPlazo, string>> = {
  // Contrato de Arrendamiento y Contrato de Suministro
  a: 'El plazo de ejecución del Contrato será de {{plazo_ejecucion}} calendario contados a partir de la legalización del contrato y firma del acta de inicio.',
  // Orden de Compra, Orden de Compraventa y Orden de Servicio
  b: 'El plazo de ejecución del Contrato será de {{plazo_ejecucion}} contado a partir de la fecha de aprobación de las respectivas pólizas. PARÁGRAFO. En el evento de la terminación del Contrato por cumplimiento del plazo pactado o por terminación bilateral EL CONTRATISTA está obligado a entregar a LA UNIVERSIDAD los documentos y demás elementos recibidos y producidos para el cumplimiento del objeto contractual.',
  // Prestación de Servicios, Prestación de Servicios Profesionales y Apoyo a la Gestión, y Obra
  c: 'El plazo de ejecución del Contrato es {{plazo_ejecucion}} contado a partir del cumplimiento de los requisitos de ejecución.',
};

/** Tipo de contrato (Parámetros, tipo 112) → grupo de texto del plazo. */
export const GRUPO_PLAZO_POR_TIPO_CONTRATO: Readonly<Record<number, GrupoPlazo>> = {
  6539: 'a', // Contrato de Arrendamiento
  6544: 'a', // Contrato de Suministro
  6537: 'b', // Orden de Servicio
  6538: 'b', // Orden de Compra
  6543: 'c', // Contrato de Obra
  6545: 'c', // Contrato de Prestación de Servicios
  6546: 'c', // Contrato de Prestación de Servicios Profesionales o Apoyo a la Gestión
};

/**
 * Tipos sin plantilla de minuta (compraventa, interadministrativo, comisión de
 * estudios, consultoría, mutuo): sin texto oficial definido; se deja el texto
 * anterior sin la unidad fija "días calendario".
 */
export const TEXTO_PLAZO_SIN_PLANTILLA =
  'El plazo de ejecución del presente contrato será de {{plazo_ejecucion}}, contados a partir del cumplimiento de los requisitos de perfeccionamiento y ejecución, y la suscripción de la correspondiente Acta de Inicio.';

export function textoPlazoPorTipo(tipoContratoId: number | null | undefined): string {
  const grupo = GRUPO_PLAZO_POR_TIPO_CONTRATO[Number(tipoContratoId)];
  return grupo ? TEXTO_PLAZO[grupo] : TEXTO_PLAZO_SIN_PLANTILLA;
}

/** Plazo con su unidad, por ejemplo "6 MESES", igual que la minuta. */
export function formatearPlazo(plazo: unknown, unidad?: string | null): string {
  if (plazo === null || plazo === undefined || plazo === '') return '';
  return `${plazo} ${unidad || ''}`.trim();
}
