import {
  AlertaContrato,
  ClaveEstadoInterno,
  ContratoTablero,
  ConteoEstados,
  DIAS_ALERTA_MAXIMO,
  DIAS_ALERTA_POR_DEFECTO,
  DIAS_ALERTA_POR_ESTADO,
  ESTADOS_TABLERO,
  ETAPAS_TABLERO,
  ETAPA_QUE_OCUPA,
  EstadoClave,
  EstadoHistorial,
  EtapaInterna,
  EstadoConEtapas,
  GrupoContratos,
  idEstadoInterno,
  NOMBRES_ESTADOS_INTERNOS,
  ROLES_TABLERO,
  RolTablero,
  TipoAlerta,
} from '../types/tablero.models';
import { fechaDdMmAaaa } from './minuta-estado';

const MS_DIA = 24 * 60 * 60 * 1000;

export function diasEntre(desde: Date, hasta: Date): number {
  const a = Date.UTC(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const b = Date.UTC(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  return Math.round((b - a) / MS_DIA);
}

export function estadoPorId(id: number | null | undefined): EstadoClave | null {
  return ESTADOS_TABLERO.find((e) => e.id === Number(id))?.clave ?? null;
}

export function diasAlerta(estado: EstadoClave): number {
  return Math.min(
    DIAS_ALERTA_POR_ESTADO[estado] ?? DIAS_ALERTA_POR_DEFECTO,
    DIAS_ALERTA_MAXIMO
  );
}

// El tablero de inicio es solo para el jefe de contratación (todos los contratos)
// y el abogado (los propios), con los roles de ROLES_TABLERO. Cualquier otro rol no ve el tablero.
export function rolTablero(roles: string[]): RolTablero | null {
  if (roles.some((r) => ROLES_TABLERO[r]?.rol === 'JEFE')) return 'JEFE';
  if (roles.some((r) => ROLES_TABLERO[r]?.rol === 'ABOGADO')) return 'ABOGADO';
  return null;
}

// Unidades ejecutoras que ve el usuario: las de sus roles de la vista del tablero.
export function unidadesTablero(roles: string[]): number[] {
  const rol = rolTablero(roles);
  return [...new Set(roles.filter((r) => rol && ROLES_TABLERO[r]?.rol === rol).map((r) => ROLES_TABLERO[r].unidad))];
}

export function conteoVacio(): ConteoEstados {
  return {
    total: 0,
    porSuscribir: 0,
    suscrito: 0,
    legalizado: 0,
    enEjecucion: 0,
    declinado: 0,
  };
}

export function contarPorEstado(contratos: ContratoTablero[]): ConteoEstados {
  const conteo = conteoVacio();
  contratos.forEach((c) => {
    if (!c.estado) return;
    conteo.total++;
    conteo[c.estado]++;
  });
  return conteo;
}

export function agruparPor(
  contratos: ContratoTablero[],
  clave: (c: ContratoTablero) => string,
  nombre: (c: ContratoTablero) => string
): GrupoContratos[] {
  const grupos = new Map<string, GrupoContratos>();
  contratos.forEach((c) => {
    if (!c.estado) return;
    const k = clave(c);
    if (!grupos.has(k)) {
      grupos.set(k, { clave: k, nombre: nombre(c), ...conteoVacio() });
    }
    const g = grupos.get(k)!;
    g.total++;
    g[c.estado]++;
  });
  return [...grupos.values()].sort((a, b) => b.total - a.total);
}

export function porcentaje(parte: number, total: number): number {
  return total ? Math.round((parte / total) * 100) : 0;
}

const TEXTOS_ALERTA: Record<TipoAlerta, (dias: number) => string> = {
  porSuscribir: (d) => `Por suscribir hace ${d} ${d === 1 ? 'día' : 'días'}`,
  suscrito: (d) => `Suscrito hace ${d} ${d === 1 ? 'día' : 'días'}, sin legalizar`,
  legalizado: (d) =>
    `Legalizado hace ${d} ${d === 1 ? 'día' : 'días'}, sin acta de inicio`,
  enEjecucion: (d) =>
    d === 0 ? 'Vence hoy' : `Vence en ${d} ${d === 1 ? 'día' : 'días'}`,
};

export function alertaDe(
  c: ContratoTablero,
  hoy: Date
): AlertaContrato | null {
  if (!c.estado || c.estado === 'declinado') return null;
  const umbral = diasAlerta(c.estado);

  if (c.estado === 'enEjecucion') {
    if (!c.fechaFinal) return null;
    const restantes = diasEntre(hoy, c.fechaFinal);
    if (restantes < 0 || restantes > umbral) return null;
    return {
      tipo: 'enEjecucion',
      contrato: c,
      dias: restantes,
      texto: TEXTOS_ALERTA.enEjecucion(restantes),
      prioridad: restantes <= 1 ? 'alta' : 'media',
    };
  }

  // Con estado interno se mide el tiempo en esa etapa; sin él, en el estado general.
  // Solo Por suscribir y Suscrito tienen etapas internas: Legalizado conserva Firmas
  // completas en el registro, pero alerta por los días desde que se legalizó.
  const conEtapas = c.estado === 'porSuscribir' || c.estado === 'suscrito';
  const interno =
    conEtapas && c.estadoInternoId != null ? NOMBRES_ESTADOS_INTERNOS[c.estadoInternoId] : undefined;
  const dias = interno ? c.diasEnEstadoInterno ?? 0 : c.diasEnEstado;
  if (dias <= umbral) return null;
  return {
    tipo: c.estado,
    contrato: c,
    dias,
    texto: interno ? textoAlertaInterna(c.estado, interno, dias) : TEXTOS_ALERTA[c.estado](dias),
    prioridad: dias > DIAS_ALERTA_MAXIMO ? 'alta' : 'media',
  };
}

// "Lleva 4 días en Firmas completas · Suscrito"
function textoAlertaInterna(estado: EstadoClave, interno: string, dias: number): string {
  const general = ESTADOS_TABLERO.find((e) => e.clave === estado)!.nombre;
  return `Lleva ${dias} ${dias === 1 ? 'día' : 'días'} en ${interno} · ${general}`;
}

// Etapas internas de un estado general según el catálogo de la unidad (ETAPAS_TABLERO).
// Solo Por suscribir y Suscrito tienen etapas internas.
export function etapasDelEstado(unidadId: number | undefined, estado: EstadoClave | null): number[] {
  const catalogo = unidadId != null ? ETAPAS_TABLERO[unidadId] : undefined;
  const claves = catalogo && estado ? catalogo[estado as EstadoConEtapas] : undefined;
  return claves ? claves.map(idEstadoInterno) : [];
}

// Por id: estado interno fuera del catálogo → id de la etapa cuyo lugar ocupa
const OCUPA_POR_ID: Record<number, number> = Object.fromEntries(
  Object.entries(ETAPA_QUE_OCUPA).map(([estado, etapa]) => [
    idEstadoInterno(estado as ClaveEstadoInterno),
    idEstadoInterno(etapa!),
  ])
);

// Etapas del estado general actual: las anteriores a la actual quedan completadas con la
// fecha en que entró a cada una (último registro dentro del tramo del estado general
// actual), la actual con su fecha y las siguientes pendientes. Los estados que no
// están en la cadena (Rechazado, ajustes, sin aprobación) ocupan el lugar de ETAPA_QUE_OCUPA.
// Rectoría (#437): ordenador y contratista firman en cualquier orden. Si el contratista tomó
// el contrato primero, sus dos etapas van antes que las del ordenador. Se decide por la
// primera de las dos que aparece en el tramo del historial o, sin historial, por la actual.
function ordenDeFirmas(etapas: number[], primero: Map<number, number>, actualId: number | null | undefined): number[] {
  const [enFirmaOrd, firmadoOrd, enFirmaCon, firmadoCon] = (
    ['EN_FIRMA_ORDENADOR', 'FIRMADO_ORDENADOR', 'EN_FIRMA_CONTRATISTA', 'FIRMADO_CONTRATISTA'] as const
  ).map(idEstadoInterno);
  const i = etapas.indexOf(enFirmaOrd);
  if (!etapas.includes(idEstadoInterno('EN_REVISION_CONTRAPARTES')) || etapas[i + 2] !== enFirmaCon) return etapas;
  const ord = Math.min(primero.get(enFirmaOrd) ?? Infinity, primero.get(firmadoOrd) ?? Infinity);
  const con = Math.min(primero.get(enFirmaCon) ?? Infinity, primero.get(firmadoCon) ?? Infinity);
  const contratistaPrimero =
    con !== ord ? con < ord : actualId === enFirmaCon || actualId === firmadoCon;
  if (!contratistaPrimero) return etapas;
  const copia = [...etapas];
  copia.splice(i, 4, enFirmaCon, firmadoCon, enFirmaOrd, firmadoOrd);
  return copia;
}

export function etapasInternas(contrato: ContratoTablero, historial: EstadoHistorial[]): EtapaInterna[] {
  const catalogo = etapasDelEstado(contrato.unidadId, contrato.estado);
  if (!catalogo.length) return [];

  // El actual es el último marcado como actual o, si ninguno lo está, el más reciente (como en el CRUD)
  const marcado = historial.map((e) => e.actual).lastIndexOf(true);
  const actualIdx = marcado >= 0 ? marcado : historial.length - 1;
  const general = historial[actualIdx]?.estado_parametro_id;
  const fechas = new Map<number, string | null>();
  // Posición del primer registro de cada estado interno dentro del tramo
  const primero = new Map<number, number>();
  for (let i = actualIdx; i >= 0 && historial[i].estado_parametro_id === general; i--) {
    const id = historial[i].estado_interno_parametro_id;
    if (id != null && !fechas.has(id)) fechas.set(id, fechaDdMmAaaa(historial[i].fecha_creacion));
    if (id != null) primero.set(id, i);
  }

  const actualId = contrato.estadoInternoId;
  const etapas = ordenDeFirmas(catalogo, primero, actualId);
  // Un estado fuera del catálogo de la unidad ocupa el lugar de la etapa que reemplaza
  const fuera = actualId != null && !etapas.includes(actualId) ? OCUPA_POR_ID[actualId] : undefined;
  const interno = fuera ?? actualId;
  const posicion = interno != null ? etapas.indexOf(interno) : -1;
  return etapas.map((id, i) => {
    const idEtapa = i === posicion && fuera != null ? actualId! : id;
    const situacion = i < posicion ? 'completada' : i === posicion ? 'actual' : 'pendiente';
    return {
      id: idEtapa,
      nombre: NOMBRES_ESTADOS_INTERNOS[idEtapa],
      situacion,
      fecha: situacion === 'pendiente' ? null : fechas.get(idEtapa) ?? null,
    };
  });
}

// Más urgente primero: más días detenido, o menos días para vencer
const urgencia = (a: AlertaContrato) =>
  a.tipo === 'enEjecucion' ? DIAS_ALERTA_MAXIMO - a.dias : a.dias;

export function calcularAlertas(
  contratos: ContratoTablero[],
  hoy: Date
): AlertaContrato[] {
  return contratos
    .map((c) => alertaDe(c, hoy))
    .filter((a): a is AlertaContrato => a !== null)
    .sort(
      (a, b) =>
        Number(b.prioridad === 'alta') - Number(a.prioridad === 'alta') ||
        urgencia(b) - urgencia(a)
    );
}
