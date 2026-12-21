import { ParametroResponse } from 'src/app/types/types';
import { environment } from 'src/environments/environment';

const TIPO_CONTRATO_COMISION_ESTUDIOS_ID = 6542;

/** Normaliza un texto para comparaciones sin tildes, en minúsculas y sin espacios extremos. */
export function normalizarTextoParametro(texto?: string | null): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Extrae el prefijo numérico inicial de `Nombre` o, en su ausencia, usa `CodigoAbreviacion`. */
export function prefijoNumericoParametro(param: ParametroResponse): string {
  const coincidenciaNombre = (param.Nombre ?? '').match(/^\s*(\d+)\s*[-–.:]/);
  if (coincidenciaNombre) {
    return coincidenciaNombre[1];
  }
  return (param.CodigoAbreviacion ?? '').trim();
}

/** En modo visualización conserva la opción histórica guardada aunque ya no esté en el catálogo filtrado. */
export function conOpcionGuardada(
  filtrados: ParametroResponse[],
  catalogoCompleto: ParametroResponse[],
  idGuardado?: number | null,
  conservar = false
): ParametroResponse[] {
  const id = Number(idGuardado);
  if (!conservar || !id || filtrados.some((p) => Number(p.Id) === id)) {
    return filtrados;
  }
  const guardado = catalogoCompleto.find((p) => Number(p.Id) === id);
  return guardado ? [...filtrados, guardado] : filtrados;
}

/** Excluye "Contrato de Comisión de Estudios" del selector de tipo de contrato. */
export function filtrarTiposContrato(
  catalogo: ParametroResponse[],
  idGuardado?: number | null,
  viewMode = false
): ParametroResponse[] {
  const lista = catalogo || [];
  const filtrados = lista.filter(
    (p) =>
      Number(p.Id) !== TIPO_CONTRATO_COMISION_ESTUDIOS_ID &&
      !normalizarTextoParametro(p.Nombre).includes('comision de estudio')
  );
  return conOpcionGuardada(filtrados, lista, idGuardado, viewMode);
}

/** Deja como única opción "5 - Estatuto de Contratación Universidad Distrital (Acuerdo 03)". */
export function filtrarRegimenesContratacion(
  catalogo: ParametroResponse[],
  idGuardado?: number | null,
  viewMode = false
): ParametroResponse[] {
  const lista = catalogo || [];
  if (lista.length === 0) {
    return [];
  }
  const filtrados = lista.filter((p) => {
    const prefijo = prefijoNumericoParametro(p);
    const nombre = normalizarTextoParametro(p.Nombre);
    return prefijo === '5' || nombre.includes('estatuto') || nombre.includes('acuerdo 03');
  });
  return conOpcionGuardada(filtrados, lista, idGuardado, viewMode);
}

/** Resuelve el ID del parámetro "6 - Otros" en el catálogo de Procedimiento (tipo 117). */
export function resolverProcedimientoOtrosId(catalogo: ParametroResponse[]): number | null {
  const lista = catalogo || [];
  const exacto = lista.find(
    (p) =>
      prefijoNumericoParametro(p) === '6' &&
      normalizarTextoParametro(p.Nombre).includes('otros')
  );
  if (exacto) {
    return Number(exacto.Id);
  }
  const porPrefijo = lista.find((p) => prefijoNumericoParametro(p) === '6');
  if (porPrefijo) {
    return Number(porPrefijo.Id);
  }
  const porNombre = lista.find((p) => normalizarTextoParametro(p.Nombre).includes('otros'));
  return porNombre ? Number(porNombre.Id) : null;
}

/** Conserva únicamente Pesos colombianos (COP), Dólar americano (USD) y Euro (EUR). */
export function filtrarMonedas(
  catalogo: ParametroResponse[],
  idGuardado?: number | null,
  viewMode = false
): ParametroResponse[] {
  const lista = catalogo || [];
  const filtrados = lista.filter((p) => {
    if (Number(p.Id) === environment.PESO_COLOMBIANO_ID) {
      return true;
    }
    const codigo = (p.CodigoAbreviacion ?? '').trim().toUpperCase();
    if (codigo === 'COP' || codigo === 'USD' || codigo === 'EUR') {
      return true;
    }
    const nombre = normalizarTextoParametro(p.Nombre);
    const esCop = /\bcop\b/.test(nombre) || (nombre.includes('peso') && nombre.includes('colombian'));
    const esUsd =
      /\busd\b/.test(nombre) ||
      (nombre.includes('dolar') && (nombre.includes('american') || nombre.includes('estadounidense'))) ||
      nombre === 'dolar' ||
      nombre === 'dolares';
    const esEur = /\beur\b/.test(nombre) || /\beuros?\b/.test(nombre);
    return esCop || esUsd || esEur;
  });
  return conOpcionGuardada(filtrados, lista, idGuardado, viewMode);
}

/** Excluye ítems genéricos en Origen de Recursos (tipo 124). */
export function filtrarOrigenesRecursos(
  catalogo: ParametroResponse[],
  idGuardado?: number | null,
  viewMode = false
): ParametroResponse[] {
  const lista = catalogo || [];
  const filtrados = lista.filter((p) => {
    const codigo = (p.CodigoAbreviacion ?? '').trim();
    const prefijo = prefijoNumericoParametro(p);
    const nombre = normalizarTextoParametro(p.Nombre);
    if (codigo === '0' || prefijo === '0') {
      return false;
    }
    if (
      nombre.includes('generico') ||
      nombre === 'origen de recursos' ||
      nombre === 'origen recursos' ||
      nombre === 'sin clasificar'
    ) {
      return false;
    }
    return true;
  });
  return conOpcionGuardada(filtrados, lista, idGuardado, viewMode);
}

/**
 * Filtra Origen de Presupuesto (tipo 125) según la unidad ejecutora:
 * - Rectoría (6818): "4 - Propio"
 * - IDEXUD (6819): "5 - Unidad de Extensión"
 * - Sin unidad aún: únicamente esas dos opciones
 */
export function filtrarOrigenPresupuestoPorUnidad(
  catalogo: ParametroResponse[],
  unidadEjecutoraId?: number | null,
  idGuardado?: number | null,
  viewMode = false
): ParametroResponse[] {
  const lista = catalogo || [];
  const esPropio = (p: ParametroResponse) =>
    prefijoNumericoParametro(p) === '4' || normalizarTextoParametro(p.Nombre).includes('propio');
  const esUnidadExtension = (p: ParametroResponse) =>
    prefijoNumericoParametro(p) === '5' || normalizarTextoParametro(p.Nombre).includes('extension');

  const ue = Number(unidadEjecutoraId);
  let filtrados: ParametroResponse[];
  if (ue === environment.UNIDADES_EJECUTORAS.RECTORIA) {
    filtrados = lista.filter(esPropio);
  } else if (ue === environment.UNIDADES_EJECUTORAS.IDEXUD) {
    filtrados = lista.filter(esUnidadExtension);
  } else {
    filtrados = lista.filter((p) => esPropio(p) || esUnidadExtension(p));
  }
  return conOpcionGuardada(filtrados, lista, idGuardado, viewMode);
}

/** Habilita únicamente Tipo de Gasto 1 (Inversión), 2 (Funcionamiento) y 5 (Contratación derivada). */
export function filtrarTiposGasto(
  catalogo: ParametroResponse[],
  idGuardado?: number | null,
  viewMode = false
): ParametroResponse[] {
  const lista = catalogo || [];
  const permitidos = new Set(['1', '2', '5']);
  const filtrados = lista.filter((p) => {
    const coincidenciaNombre = (p.Nombre ?? '').match(/^\s*(\d+)\s*[-–.:]/);
    if (coincidenciaNombre) {
      return permitidos.has(coincidenciaNombre[1]);
    }
    const codigo = (p.CodigoAbreviacion ?? '').trim();
    if (permitidos.has(codigo)) {
      return true;
    }
    const nombre = normalizarTextoParametro(p.Nombre);
    return (
      nombre.includes('inversion') ||
      nombre.includes('funcionamiento') ||
      nombre.includes('derivada')
    );
  });
  return conOpcionGuardada(filtrados, lista, idGuardado, viewMode);
}

/** Resuelve el ID del parámetro por defecto "6 - Prestación de Servicios" en Tema Gasto Inversión (tipo 126). */
export function resolverTemaGastoDefectoId(catalogo: ParametroResponse[]): number | null {
  const lista = catalogo || [];
  const exacto = lista.find(
    (p) =>
      prefijoNumericoParametro(p) === '6' &&
      normalizarTextoParametro(p.Nombre).includes('prestacion de servicio')
  );
  if (exacto) {
    return Number(exacto.Id);
  }
  const porPrefijo = lista.find((p) => prefijoNumericoParametro(p) === '6');
  if (porPrefijo) {
    return Number(porPrefijo.Id);
  }
  const porNombre = lista.find((p) =>
    normalizarTextoParametro(p.Nombre).includes('prestacion de servicio')
  );
  return porNombre ? Number(porNombre.Id) : null;
}
