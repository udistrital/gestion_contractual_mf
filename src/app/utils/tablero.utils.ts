import {
  AlertaContrato,
  ContratoTablero,
  ConteoEstados,
  DIAS_ALERTA_MAXIMO,
  DIAS_ALERTA_POR_DEFECTO,
  DIAS_ALERTA_POR_ESTADO,
  ESTADOS_TABLERO,
  EstadoClave,
  EstadoHistorial,
  EtapaInterna,
  GrupoContratos,
  NOMBRES_ESTADOS_INTERNOS,
  ROLES_TABLERO,
  RolTablero,
  TipoAlerta,
} from '../types/tablero.models';
import { environment } from 'src/environments/environment';
import { flujoEstados } from './rolesEstados';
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

  // Con estado interno se mide el tiempo en esa etapa; sin él, en el estado general
  const interno = c.estadoInternoId != null ? NOMBRES_ESTADOS_INTERNOS[c.estadoInternoId] : undefined;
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

const EI = environment.ESTADOS_INTERNOS;

// Etapas internas de un estado general en el orden del flujo de aprobación de la unidad
// (flujoEstados): Por suscribir va de Borrador a Aprobado por el jefe y Suscrito, de ahí
// a Firmas completas. Los demás estados generales no tienen etapas internas.
export function etapasDelEstado(unidadId: number | undefined, estado: EstadoClave | null): number[] {
  const flujo = unidadId != null ? flujoEstados[unidadId] : undefined;
  if (!flujo || (estado !== 'porSuscribir' && estado !== 'suscrito')) return [];
  // IDEXUD empieza en la revisión del proyecto y su tramo Por suscribir termina en la firma del contratista.
  const idexud = unidadId === environment.UNIDADES_EJECUTORAS.IDEXUD;
  const inicio = idexud ? EI.EN_REVISION_PROYECTO : EI.EN_REVISION_JEFE;
  const cadena = [EI.BORRADOR, inicio];
  for (let actual = inicio; flujo[actual] && cadena.length < 20; ) {
    const [automatico, siguiente] = flujo[actual] as [number, number];
    cadena.push(automatico, siguiente);
    actual = siguiente;
  }
  const corte = cadena.indexOf(idexud ? EI.FIRMADO_CONTRATISTA : EI.APROBADO_JEFE) + 1;
  return estado === 'porSuscribir' ? cadena.slice(0, corte) : cadena.slice(corte);
}

// Etapas del estado general actual: las anteriores a la actual quedan completadas con la
// fecha en que entró a cada una (último registro dentro del tramo del estado general
// actual), la actual con su fecha y las siguientes pendientes. Rechazado ocupa el lugar
// de Borrador, porque el abogado debe ajustar y volver a enviar.
export function etapasInternas(contrato: ContratoTablero, historial: EstadoHistorial[]): EtapaInterna[] {
  const etapas = etapasDelEstado(contrato.unidadId, contrato.estado);
  if (!etapas.length) return [];

  // El actual es el último marcado como actual o, si ninguno lo está, el más reciente (como en el CRUD)
  const marcado = historial.map((e) => e.actual).lastIndexOf(true);
  const actualIdx = marcado >= 0 ? marcado : historial.length - 1;
  const general = historial[actualIdx]?.estado_parametro_id;
  const fechas = new Map<number, string | null>();
  for (let i = actualIdx; i >= 0 && historial[i].estado_parametro_id === general; i--) {
    const id = historial[i].estado_interno_parametro_id;
    if (id != null && !fechas.has(id)) fechas.set(id, fechaDdMmAaaa(historial[i].fecha_creacion));
  }

  const interno = contrato.estadoInternoId === EI.RECHAZADO ? EI.BORRADOR : contrato.estadoInternoId;
  const posicion = interno != null ? etapas.indexOf(interno) : -1;
  return etapas.map((id, i) => {
    const rechazado = i === posicion && contrato.estadoInternoId === EI.RECHAZADO;
    const idEtapa = rechazado ? EI.RECHAZADO : id;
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
