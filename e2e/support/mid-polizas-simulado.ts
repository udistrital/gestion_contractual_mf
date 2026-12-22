import { Route } from '@playwright/test';
import { ok } from './servicios-simulados';

/**
 * gestion_contractual_mid simulado para las E2E del acta de póliza (#447): pólizas, estados
 * de la póliza, amparos del contrato y las consultas directas del MF al CRUD que usan esas
 * pantallas. Reproduce el contrato de mid feature/447-estados-poliza (GET y POST
 * /polizas/estados, POST y PUT /polizas) con datos ficticios. La tabla de transiciones vive
 * aquí, en la prueba, no en el MF: el MF solo muestra las `acciones` que responde.
 *
 * Los usuarios se distinguen por el token (Authorization), como en el MID real.
 */

export const RECTORIA = 6818;
export const IDEXUD = 6819;
export const MINUTA_APROBADA = 6817;
export const BORRADOR = 6802;
export const ROL_SUPERVISOR = 'SUPERVISOR_PRUEBA_447';

export interface UsuarioSimulado {
  roles: string[];
  documento?: string;
}

type Codigo =
  | 'POR_REGISTRAR_ACTA'
  | 'REGISTRADA'
  | 'EN_REVISION_JEFE'
  | 'ACTA_APROBADA_JEFE'
  | 'EN_REVISION_SUPERVISOR'
  | 'ACTA_APROBADA_SUPERVISOR'
  | 'RECHAZADA';

type Actor = 'abogado' | 'jefe' | 'supervisor';

interface Transicion {
  origen: Codigo[];
  evento: string;
  actividad: string;
  actor: Actor;
  destino: Codigo;
  siguiente?: Codigo;
  motivo?: boolean;
  acta?: boolean;
}

const TRANSICIONES: Transicion[] = [
  { origen: ['POR_REGISTRAR_ACTA', 'RECHAZADA'], evento: 'registrar-acta', actividad: 'Registrar acta firmada por el abogado', actor: 'abogado', destino: 'REGISTRADA', acta: true },
  { origen: ['REGISTRADA'], evento: 'enviar-a-jefe', actividad: 'Enviar al jefe', actor: 'abogado', destino: 'EN_REVISION_JEFE' },
  { origen: ['EN_REVISION_JEFE', 'ACTA_APROBADA_JEFE'], evento: 'aprobar', actividad: 'Aprobar acta (jefe)', actor: 'jefe', destino: 'ACTA_APROBADA_JEFE', siguiente: 'EN_REVISION_SUPERVISOR', acta: true },
  { origen: ['EN_REVISION_SUPERVISOR'], evento: 'aprobar', actividad: 'Aprobar acta (supervisor)', actor: 'supervisor', destino: 'ACTA_APROBADA_SUPERVISOR' },
  { origen: ['EN_REVISION_JEFE'], evento: 'rechazar', actividad: 'Rechazar (jefe)', actor: 'jefe', destino: 'RECHAZADA', motivo: true },
  { origen: ['EN_REVISION_SUPERVISOR'], evento: 'rechazar', actividad: 'Rechazar (supervisor)', actor: 'supervisor', destino: 'RECHAZADA', motivo: true },
];

const ROLES: Record<number, Record<'abogado' | 'jefe', string>> = {
  [RECTORIA]: { abogado: 'ABOGADO_CONTRATACION_RECTOR', jefe: 'JEFE_CONTRATACION_RECTOR' },
  [IDEXUD]: { abogado: 'ABOGADO_CONTRATACION_IDEXUD', jefe: 'JEFE_CONTRATACION_IDEXUD' },
};

const EDITABLES: Codigo[] = ['POR_REGISTRAR_ACTA', 'REGISTRADA', 'RECHAZADA'];

export interface FallaMid {
  /** 'POST polizas/estados', 'PUT polizas'… */
  operacion: string;
  status: number;
  Data?: unknown;
  /** Estado en que queda la póliza (p. ej. el jefe aprobó pero no pasó al supervisor). */
  dejarEn?: Codigo;
  veces?: number;
  /** Llamadas que coinciden y se dejan pasar antes de fallar (p. ej. el segundo amparo). */
  saltar?: number;
}

export class MidPolizasSimulado {
  readonly contratos = new Map<number, { unidad: number; estadoInterno: number; supervisores: string[] }>();
  readonly polizas = new Map<number, any>();
  readonly historial = new Map<number, any[]>();
  readonly actas = new Map<number, any | null>();
  readonly amparos: any[] = [];
  readonly llamadas: Array<{ metodo: string; ruta: string; body?: any }> = [];
  readonly usuarios: Record<string, UsuarioSimulado> = {};
  fallas: FallaMid[] = [];
  private secuencia = 100;
  private reloj = Date.UTC(2026, 11, 21, 13, 0, 0);

  conContrato(id: number, unidad: number, estadoInterno: number, supervisores: string[] = []): this {
    this.contratos.set(id, { unidad, estadoInterno, supervisores });
    return this;
  }

  conAmparo(contratoId: number, amparo: Record<string, unknown>): this {
    this.amparos.push({ id: ++this.secuencia, contrato_general_id: contratoId, poliza_id: null, valor: null, fecha_inicio: null, fecha_fin: null, ...amparo });
    return this;
  }

  conUsuario(token: string, usuario: UsuarioSimulado): this {
    this.usuarios[token] = usuario;
    return this;
  }

  /** Cambia el estado por fuera de la pantalla (otra pestaña u otro usuario). */
  forzarEstado(polizaId: number, codigo: Codigo) {
    this.agregarEstado(polizaId, codigo, null, 0, 'OTRO_USUARIO');
  }

  estadoActual(polizaId: number): Codigo | null {
    const h = this.historial.get(polizaId) ?? [];
    return h.length ? h[h.length - 1].codigo : null;
  }

  polizaDeContrato(contratoId: number) {
    return [...this.polizas.values()].find((p) => p.contrato_general_id === contratoId && p.activo);
  }

  escrituras(prefijo = ''): string[] {
    return this.llamadas
      .filter((l) => l.metodo !== 'GET' && `${l.metodo} ${l.ruta}`.startsWith(prefijo))
      .map((l) => `${l.metodo} ${l.ruta}`);
  }

  /** Responde las rutas de pólizas del MID y del CRUD; null si la ruta no es de aquí. */
  responder(route: Route, ruta: string, query: URLSearchParams): Promise<void> | null {
    const req = route.request();
    const metodo = req.method();
    const token = (req.headers()['authorization'] ?? '').replace(/^Bearer /, '');
    const body = (() => {
      try {
        return req.postDataJSON();
      } catch {
        return undefined;
      }
    })();
    const json = (status: number, data: unknown) => route.fulfill({ status, json: data });
    const error = (status: number, Message: string, Data: unknown = null) =>
      json(status, { Success: false, Status: status, Message, Data });

    const mid = ruta.match(/^gestion_contractual_mid\/(.*)$/)?.[1];
    const crud = ruta.match(/^gestion_contractual_crud\/v1\/(.*)$/)?.[1];
    if (mid === undefined && crud === undefined) return null;
    if (metodo === 'OPTIONS') return route.fulfill({ status: 204 });
    const recurso = (mid ?? crud ?? '').replace(/\/$/, '');
    if (metodo !== 'GET') this.llamadas.push({ metodo, ruta: recurso, body });
    else this.llamadas.push({ metodo, ruta: `${recurso}?${query.toString()}` });

    const falla = this.fallas.find(
      (f) => f.operacion === `${metodo} ${recurso.replace(/\/\d+$/, '')}` && (f.veces ?? 1) > 0
    );
    if (falla && (falla.saltar ?? 0) > 0) {
      falla.saltar = (falla.saltar ?? 0) - 1;
    } else if (falla) {
      falla.veces = (falla.veces ?? 1) - 1;
      const polizaId = Number(query.get('poliza_id'));
      if (falla.dejarEn && polizaId) this.agregarEstado(polizaId, falla.dejarEn, null, body?.usuario_id ?? 0, body?.usuario_rol ?? '');
      return error(falla.status, `Falla simulada (${falla.status})`, falla.Data ?? null);
    }

    // ------------------------------------------------------------------ CRUD directo
    if (crud !== undefined) {
      const consulta = query.get('query') ?? '';
      if (recurso === 'contratos-generales' && metodo === 'GET') {
        const vigencia = consulta.match(/vigencia_id:(\d+)/)?.[1];
        const filas = [...this.contratos.entries()].map(([id, c]) => ({ Id: id, UnidadEjecutoraId: c.unidad }));
        return json(200, ok(vigencia ? filas : [{}]));
      }
      if (recurso === 'estados-contrato' && metodo === 'GET') {
        const estado = Number(consulta.match(/estado_interno_parametro_id:(\d+)/)?.[1]);
        const filas = [...this.contratos.entries()]
          .filter(([, c]) => c.estadoInterno === estado)
          .map(([id]) => ({ id: id * 10, contrato_general_id: { id }, estado_interno_parametro_id: estado, actual: true }));
        return json(200, ok(filas.length ? filas : [{}]));
      }
      if (recurso === 'documentos-contratos' && metodo === 'POST') {
        const fila = { id: ++this.secuencia, ...body, fecha_creacion: this.ahora() };
        if (body?.entidad_tipo === 'poliza') this.actas.set(Number(body.entidad_id), fila);
        return json(201, ok(fila));
      }
      if (recurso === 'documentos-contratos' && metodo === 'GET') {
        const polizaId = Number(consulta.match(/entidad_id:(\d+)/)?.[1]);
        const acta = this.actas.get(polizaId);
        return json(200, ok(acta ? [acta] : [{}]));
      }
      return null;
    }

    // ------------------------------------------------------------------ MID
    if (recurso === 'polizas' && metodo === 'GET') {
      const contratoId = Number(decodeURIComponent(query.get('query') ?? '').match(/contrato_general_id"?(?:\.id)?"?\s*:\s*(\d+)/)?.[1]);
      const poliza = this.polizaDeContrato(contratoId);
      return json(200, ok(poliza ? [{ ...poliza, contrato_general_id: { id: contratoId } }] : []));
    }
    if (recurso === 'polizas' && metodo === 'POST') {
      const contrato = this.contratos.get(Number(body?.contrato_general_id));
      if (!body?.usuario_id || !body?.usuario_rol) return error(400, 'usuario_id y usuario_rol son obligatorios');
      if (!contrato) return error(404, 'Contrato no encontrado');
      if (!this.tieneRol(token, body.usuario_rol) || ROLES[contrato.unidad]?.abogado !== body.usuario_rol)
        return error(403, 'El rol no puede registrar la póliza');
      if (contrato.unidad === RECTORIA && contrato.estadoInterno !== MINUTA_APROBADA)
        return error(409, `El contrato ${body.contrato_general_id} no está en MINUTA_APROBADA`);
      const id = ++this.secuencia;
      const poliza = { ...body, id, activo: true };
      delete poliza.usuario_id;
      delete poliza.usuario_rol;
      poliza.contrato_general_id = Number(body.contrato_general_id);
      this.polizas.set(id, poliza);
      if (contrato.unidad === RECTORIA) this.agregarEstado(id, 'POR_REGISTRAR_ACTA', null, body.usuario_id, body.usuario_rol);
      return json(201, { Success: true, Status: 201, Message: 'Póliza registrada', Data: poliza });
    }
    const put = recurso.match(/^polizas\/(\d+)$/);
    if (put && metodo === 'PUT') {
      const id = Number(put[1]);
      const poliza = this.polizas.get(id);
      if (!poliza) return error(404, 'Póliza no encontrada');
      const contrato = this.contratos.get(poliza.contrato_general_id)!;
      if (!body?.usuario_rol || ROLES[contrato.unidad]?.abogado !== body.usuario_rol || !this.tieneRol(token, body.usuario_rol))
        return error(403, 'El rol no puede editar la póliza');
      const { usuario_id, usuario_rol, ...datos } = body;
      if (contrato.unidad !== RECTORIA) {
        Object.assign(poliza, datos, { id, contrato_general_id: poliza.contrato_general_id });
        return json(200, ok({ ...poliza }, 'Póliza actualizada'));
      }
      const actual = this.estadoActual(id);
      if (!actual || !EDITABLES.includes(actual)) return error(409, `La póliza está en ${actual}: no se puede editar`);
      Object.assign(poliza, datos, { id, contrato_general_id: poliza.contrato_general_id });
      if (actual === 'REGISTRADA') {
        this.agregarEstado(id, 'POR_REGISTRAR_ACTA', null, usuario_id, usuario_rol);
        this.actas.set(id, null);
        return json(200, ok({ ...poliza, acta_desactualizada: true, estado: 'POR_REGISTRAR_ACTA' }, 'Póliza actualizada: volvió a POR_REGISTRAR_ACTA y debe cargar el acta de nuevo'));
      }
      return json(200, ok({ ...poliza, acta_desactualizada: false }, 'Póliza actualizada'));
    }
    if (recurso === 'polizas/estados' && metodo === 'GET') {
      return this.consultar(Number(query.get('poliza_id')), token, json, error);
    }
    if (recurso === 'polizas/estados' && metodo === 'POST') {
      return this.registrarEvento(Number(query.get('poliza_id')), token, body, json, error);
    }
    const amparosContrato = recurso.match(/^amparos-contratos\/(\d+)$/);
    if (amparosContrato && metodo === 'GET') {
      const filas = this.amparos.filter((a) => a.contrato_general_id === Number(amparosContrato[1]));
      return json(200, ok(filas.map((a) => ({ ...a }))));
    }
    const amparo = recurso.match(/^amparos-polizas\/(\d+)$/);
    if (amparo && metodo === 'PUT') {
      const fila = this.amparos.find((a) => a.id === Number(amparo[1]));
      if (!fila) return error(404, 'Amparo no encontrado');
      // Como el MID (#447): 409 si la póliza guardada o la del cuerpo es de Rectoría y no
      // está en POR_REGISTRAR_ACTA ni RECHAZADA.
      const afectadas = [fila.poliza_id, body && 'poliza_id' in body ? body.poliza_id : null]
        .map((id) => Number(id))
        .filter((id, i, todas) => id > 0 && todas.indexOf(id) === i);
      const bloqueadas = afectadas.filter((id) => {
        const poliza = this.polizas.get(id);
        const actual = this.estadoActual(id);
        return (
          poliza &&
          this.contratos.get(poliza.contrato_general_id)?.unidad === RECTORIA &&
          actual !== null &&
          !['POR_REGISTRAR_ACTA', 'RECHAZADA'].includes(actual)
        );
      });
      if (bloqueadas.length > 0) {
        const detalle = bloqueadas.map((id) => `la póliza ${id} está en ${this.estadoActual(id)}`).join('; ');
        return error(
          409,
          `No se pueden modificar los amparos: ${detalle}. Los amparos solo se modifican con la póliza en POR_REGISTRAR_ACTA o RECHAZADA`,
          { polizas_bloqueadas: bloqueadas.map((id) => ({ poliza_id: id, estado: this.estadoActual(id) })) }
        );
      }
      Object.assign(fila, body);
      return json(200, ok({ ...fila }));
    }
    return null;
  }

  private consultar(polizaId: number, token: string, json: any, error: any) {
    const poliza = this.polizas.get(polizaId);
    if (!poliza) return error(404, 'Póliza no encontrada');
    const contrato = this.contratos.get(poliza.contrato_general_id)!;
    const base = { poliza_id: polizaId, contrato_general_id: poliza.contrato_general_id, unidad_ejecutora_id: contrato.unidad };
    if (contrato.unidad !== RECTORIA) {
      return json(200, ok({ ...base, flujo: false, estado: null, historial: [], acta: null, acciones: [] }));
    }
    const historial = this.historial.get(polizaId) ?? [];
    const actual = this.estadoActual(polizaId);
    const actores = this.actoresDe(token, contrato);
    const acciones = TRANSICIONES.filter((t) => actual && t.origen.includes(actual) && actores.includes(t.actor)).map((t) => ({
      evento: t.evento,
      actividad: t.actividad,
      actor: t.actor,
      rol: this.rolDe(t.actor, contrato.unidad),
      destino: t.destino,
      ...(t.siguiente && { siguiente: t.siguiente }),
      requiere_motivo: !!t.motivo,
      requiere_documento: !!t.acta && actual !== t.destino,
    }));
    return json(
      200,
      ok({ ...base, flujo: true, estado: historial[historial.length - 1] ?? null, historial, acta: this.actas.get(polizaId) ?? null, acciones })
    );
  }

  private registrarEvento(polizaId: number, token: string, body: any, json: any, error: any) {
    const poliza = this.polizas.get(polizaId);
    if (!poliza) return error(404, 'Póliza no encontrada');
    const contrato = this.contratos.get(poliza.contrato_general_id)!;
    if (contrato.unidad !== RECTORIA) return error(409, 'La unidad ejecutora no tiene el flujo del acta');
    if (!body?.usuario_id || !body?.usuario_rol || !body?.evento) return error(400, 'evento, usuario_id y usuario_rol son obligatorios');
    if (!this.tieneRol(token, body.usuario_rol)) return error(403, 'El rol no corresponde al usuario');
    const actual = this.estadoActual(polizaId);
    const fueraDeTurno = () => error(409, `La póliza está en ${actual}: el evento ${body.evento} no aplica`);
    const candidatas = TRANSICIONES.filter((t) => t.evento === body.evento && actual && t.origen.includes(actual));
    if (candidatas.length === 0) return fueraDeTurno();
    const t = candidatas.find((c) => this.rolDe(c.actor, contrato.unidad) === body.usuario_rol);
    // Como el MID: si el rol tiene el evento desde otro estado, es una acción fuera de turno (409).
    if (!t && TRANSICIONES.some((c) => c.evento === body.evento && this.rolDe(c.actor, contrato.unidad) === body.usuario_rol))
      return fueraDeTurno();
    if (!t) return error(403, 'El rol no puede ejecutar este evento');
    if (t.actor === 'supervisor' && !this.actoresDe(token, contrato).includes('supervisor'))
      return error(403, `Solo el supervisor principal del contrato ${poliza.contrato_general_id} puede revisar el acta de la póliza`);
    if (t.motivo && (!body.motivo || String(body.motivo).length > 250)) return error(400, 'motivo es obligatorio (máximo 250)');
    const requiereActa = !!t.acta && actual !== t.destino;
    if (requiereActa && !body.documento?.documento_id) return error(400, 'documento es obligatorio');

    if (requiereActa) {
      this.actas.set(polizaId, {
        id: ++this.secuencia,
        documento_id: body.documento.documento_id,
        documento_enlace: body.documento.documento_enlace,
        tipo_documento_id: 176,
        usuario_id: body.usuario_id,
        usuario_rol: body.usuario_rol,
        fecha_creacion: this.ahora(),
      });
    }
    if (actual !== t.destino) this.agregarEstado(polizaId, t.destino, body.motivo ?? null, body.usuario_id, body.usuario_rol);
    if (t.siguiente) this.agregarEstado(polizaId, t.siguiente, null, body.usuario_id, body.usuario_rol);
    const historial = this.historial.get(polizaId)!;
    return json(201, {
      Success: true,
      Status: 201,
      Message: 'Estado registrado',
      Data: { poliza_id: polizaId, evento: body.evento, estado: historial[historial.length - 1], estados: historial, acta: this.actas.get(polizaId) ?? null },
    });
  }

  private actoresDe(token: string, contrato: { unidad: number; supervisores: string[] }): Actor[] {
    const usuario = this.usuarios[token];
    if (!usuario) return [];
    const actores: Actor[] = [];
    const roles = ROLES[contrato.unidad];
    if (roles && usuario.roles.includes(roles.abogado)) actores.push('abogado');
    if (roles && usuario.roles.includes(roles.jefe)) actores.push('jefe');
    // Supervisor principal: el primero agregado al contrato (menor id).
    if (usuario.roles.includes(ROL_SUPERVISOR) && usuario.documento && contrato.supervisores[0] === usuario.documento)
      actores.push('supervisor');
    return actores;
  }

  private rolDe(actor: Actor, unidad: number) {
    return actor === 'supervisor' ? ROL_SUPERVISOR : ROLES[unidad][actor];
  }

  private tieneRol(token: string, rol: string) {
    return !!this.usuarios[token]?.roles.includes(rol);
  }

  private agregarEstado(polizaId: number, codigo: Codigo, motivo: string | null, usuarioId: number, rol: string) {
    const h = this.historial.get(polizaId) ?? [];
    h.push({
      id: ++this.secuencia,
      estado_parametro_id: 7000 + h.length,
      codigo,
      motivo,
      usuario_id: usuarioId,
      usuario_rol: rol,
      fecha_creacion: this.ahora(),
      inferido: false,
    });
    this.historial.set(polizaId, h);
  }

  private ahora() {
    this.reloj += 60_000;
    return new Date(this.reloj).toISOString();
  }
}
