import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';
import { ContratoGeneralCrudService } from './contrato-general-crud.service';
import { ContratoGeneralMidService } from './contrato-general-mid.service';
import { OrdenadoresSupervisoresContratacionMidService } from './ordenadores-supervisores-contratacion-mid.service';
import { ContratoGeneral, SupervisorData, SupervisorToSave } from '../types/types';
import { environment } from 'src/environments/environment';
import { firmasDeLaRonda } from '../utils/maquina-estados';

export type EstadoVigencia = 'vigente' | 'proximo_vencer' | 'vencido' | 'sin_fecha';

export interface DatosOrdenadorResumen {
  id: number | null;
  rolId: number | null;
  nombre: string;
  cargo: string;
  documento: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  fechaFinTexto: string;
  estadoVigencia: EstadoVigencia;
}

export interface ValidacionOrdenador {
  registrado: DatosOrdenadorResumen | null;
  vigente: DatosOrdenadorResumen | null;
  cambioDetectado: boolean;
  vencido: boolean;
  errorConsulta?: boolean;
}

export interface DatosSupervisorResumen {
  dependenciaId: number | null;
  dependenciaNombre: string;
  nombre: string;
  cargo: string;
  documento: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  fechaFinTexto: string;
  estadoVigencia: EstadoVigencia;
}

export interface ValidacionSupervisor {
  registrado: DatosSupervisorResumen;
  vigente: DatosSupervisorResumen | null;
  cambioDetectado: boolean;
  vencido: boolean;
  errorConsulta?: boolean;
}

export interface ValidacionResponsablesContrato {
  contratoId: number;
  numeroContrato: string;
  ordenador: ValidacionOrdenador;
  supervisores: ValidacionSupervisor[];
  hayCambioOrdenador: boolean;
  hayCambioSupervisor: boolean;
  hayCambios: boolean;
  hayVencidos: boolean;
  yaFirmadoPorOrdenador: boolean;
  errorConsulta: boolean;
}

const DIAS_PROXIMO_VENCER = 15;

/** Formatea una fecha ISO/YYYY-MM-DD a DD/MM/YYYY sin corrimiento de zona horaria. */
export function formatearFechaVigencia(fecha?: string | null): string {
  const texto = String(fecha ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (!match) return 'Sin fecha fin';
  const [, anio, mes, dia] = match;
  return `${dia}/${mes}/${anio}`;
}

/** Clasifica la vigencia de una fecha fin frente al día de hoy. */
export function clasificarVigencia(fechaFin?: string | null, hoy: Date = new Date()): EstadoVigencia {
  const texto = String(fechaFin ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (!match) return 'sin_fecha';
  const [, anio, mes, dia] = match;
  const fecha = new Date(Number(anio), Number(mes) - 1, Number(dia));
  fecha.setHours(0, 0, 0, 0);
  const referencia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const diffDias = Math.floor((fecha.getTime() - referencia.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDias < 0) return 'vencido';
  if (diffDias <= DIAS_PROXIMO_VENCER) return 'proximo_vencer';
  return 'vigente';
}

/**
 * True cuando el ordenador ya firmó en la ronda actual o la minuta ya está aprobada.
 * Tras un RECHAZADO se abre una nueva ronda y vuelve a devolver false (#456).
 */
export function esFirmadoPorOrdenador(
  estadoInternoActual?: number | null,
  historialEstados?: number[]
): boolean {
  const { FIRMADO_ORDENADOR, MINUTA_APROBADA } = environment.ESTADOS_INTERNOS;
  if (
    estadoInternoActual === FIRMADO_ORDENADOR ||
    estadoInternoActual === MINUTA_APROBADA
  ) {
    return true;
  }
  if (historialEstados && historialEstados.length > 0) {
    return firmasDeLaRonda(historialEstados).ordenador;
  }
  return false;
}

interface CacheConsultasLote {
  ordenadoresActuales: Map<number, Observable<any | null>>;
  supervisoresPorDep: Map<string, Observable<SupervisorData | null>>;
  dependenciasNombre: Map<number, Observable<string | null>>;
}

function crearCacheLote(): CacheConsultasLote {
  return {
    ordenadoresActuales: new Map(),
    supervisoresPorDep: new Map(),
    dependenciasNombre: new Map(),
  };
}

@Injectable({
  providedIn: 'root',
})
export class ValidacionResponsablesService {
  private readonly crudService = inject(ContratoGeneralCrudService);
  private readonly midService = inject(ContratoGeneralMidService);
  private readonly ordenadoresSupervisoresService = inject(
    OrdenadoresSupervisoresContratacionMidService
  );

  /** Consulta el estado interno actual y el historial completo (del más antiguo al actual) de un contrato. */
  leerEstadosContrato(
    contratoId: number
  ): Observable<{ actual: number | null; historial: number[] }> {
    return this.crudService
      .getEstados({
        query: `contrato_general_id.id:${contratoId},activo:true`,
        sortby: 'fecha_creacion,id',
        order: 'desc',
        limit: 0,
      })
      .pipe(
        map((res: any) => {
          const lista = Array.isArray(res?.Data) ? res.Data : [];
          const actual = lista[0]?.estado_interno_parametro_id
            ? Number(lista[0].estado_interno_parametro_id)
            : null;
          const historial = lista
            .map((e: any) => Number(e?.estado_interno_parametro_id))
            .filter((id: number) => Number.isFinite(id) && id > 0)
            .reverse();
          return { actual, historial };
        }),
        catchError(() => of({ actual: null, historial: [] }))
      );
  }

  validarContrato(
    contratoId: number,
    opciones?: {
      numeroContrato?: string;
      estadoInternoActual?: number | null;
      historialEstados?: number[];
      hoy?: Date;
    },
    cache?: CacheConsultasLote
  ): Observable<ValidacionResponsablesContrato> {
    const numeroContrato = opciones?.numeroContrato || `ID #${contratoId}`;
    const hoy = opciones?.hoy ?? new Date();
    const necesitaEstados =
      opciones?.historialEstados === undefined &&
      opciones?.estadoInternoActual !== environment.ESTADOS_INTERNOS.FIRMADO_ORDENADOR &&
      opciones?.estadoInternoActual !== environment.ESTADOS_INTERNOS.MINUTA_APROBADA;

    const estados$ = necesitaEstados
      ? this.crudService
          .getEstados({
            query: `contrato_general_id.id:${contratoId},activo:true`,
            sortby: 'fecha_creacion,id',
            order: 'desc',
            limit: 0,
          })
          .pipe(
            map((res: any) => {
              const lista = Array.isArray(res?.Data) ? res.Data : [];
              const actual = lista[0]?.estado_interno_parametro_id
                ? Number(lista[0].estado_interno_parametro_id)
                : (opciones?.estadoInternoActual ?? null);
              const historial = lista
                .map((e: any) => Number(e?.estado_interno_parametro_id))
                .filter((id: number) => Number.isFinite(id) && id > 0)
                .reverse();
              return { actual, historial };
            }),
            catchError(() =>
              of({
                actual: opciones?.estadoInternoActual ?? null,
                historial: opciones?.historialEstados ?? [],
              })
            )
          )
      : of({
          actual: opciones?.estadoInternoActual ?? null,
          historial: opciones?.historialEstados ?? [],
        });

    const ordenadorFila$ = this.crudService
      .getOrdenadores({
        query: `contrato_general_id.id:${contratoId},activo:true`,
        sortby: 'id',
        order: 'desc',
        limit: 1,
      })
      .pipe(
        map((res: any) => ({ fila: res?.Data?.[0] ?? null, error: false })),
        catchError(() => of({ fila: null, error: true }))
      );

    const supervisoresFilas$ = this.crudService
      .getSupervisores({
        query: `contrato_general_id.id:${contratoId},activo:true`,
        sortby: 'id',
        order: 'asc',
        limit: 0,
      })
      .pipe(
        map((res: any) => ({
          filas: (Array.isArray(res?.Data) ? res.Data : []) as SupervisorToSave[],
          error: false,
        })),
        catchError(() => of({ filas: [] as SupervisorToSave[], error: true }))
      );

    return forkJoin({
      estados: estados$,
      ordenadorFila: ordenadorFila$,
      supervisoresFilas: supervisoresFilas$,
    }).pipe(
      switchMap(({ estados, ordenadorFila, supervisoresFilas }) => {
        const yaFirmadoPorOrdenador = esFirmadoPorOrdenador(
          estados.actual,
          estados.historial
        );
        return forkJoin({
          ordenador: this.resolverValidacionOrdenador(
            ordenadorFila.fila,
            ordenadorFila.error,
            hoy,
            cache
          ),
          supervisores: this.resolverValidacionSupervisores(
            supervisoresFilas.filas,
            supervisoresFilas.error,
            hoy,
            cache
          ),
        }).pipe(
          map(({ ordenador, supervisores }) => {
            const hayCambioOrdenador = ordenador.cambioDetectado;
            const hayCambioSupervisor = supervisores.some((s) => s.cambioDetectado);
            const hayCambios = hayCambioOrdenador || hayCambioSupervisor;
            const hayVencidos =
              ordenador.vencido || supervisores.some((s) => s.vencido);
            const errorConsulta =
              ordenadorFila.error ||
              supervisoresFilas.error ||
              Boolean(ordenador.errorConsulta) ||
              supervisores.some((s) => s.errorConsulta);

            return {
              contratoId,
              numeroContrato,
              ordenador,
              supervisores,
              hayCambioOrdenador,
              hayCambioSupervisor,
              hayCambios,
              hayVencidos,
              yaFirmadoPorOrdenador,
              errorConsulta,
            };
          })
        );
      })
    );
  }

  validarLote(
    contratos: ContratoGeneral[],
    hoy: Date = new Date()
  ): Observable<ValidacionResponsablesContrato[]> {
    if (!contratos || contratos.length === 0) return of([]);
    const cache = crearCacheLote();
    return forkJoin(
      contratos.map((c) => {
        const contratoId = Number(c.id);
        const numeroContrato =
          c.numero_contrato || c.consecutivo_elaboracion || `ID #${contratoId}`;
        const estadoInternoActual = c.estados?.estado_interno_parametro_id
          ? Number(c.estados.estado_interno_parametro_id)
          : null;
        return this.validarContrato(
          contratoId,
          { numeroContrato, estadoInternoActual, hoy },
          cache
        );
      })
    );
  }

  private resolverValidacionOrdenador(
    fila: { ordenador_argo_id?: number | null; fecha_creacion?: string; documento_identidad?: string } | null,
    errorCrud: boolean,
    hoy: Date,
    cache?: CacheConsultasLote
  ): Observable<ValidacionOrdenador> {
    if (errorCrud) {
      return of({
        registrado: null,
        vigente: null,
        cambioDetectado: false,
        vencido: false,
        errorConsulta: true,
      });
    }
    const valor = Number(fila?.ordenador_argo_id);
    if (!fila || !Number.isFinite(valor) || valor <= 0) {
      return of({
        registrado: null,
        vigente: null,
        cambioDetectado: false,
        vencido: false,
      });
    }

    return this.ordenadoresSupervisoresService.getOrdenadorPorId(valor).pipe(
      map((res: any) => (res?.Data && !Array.isArray(res.Data) ? res.Data : res?.Data?.[0]) ?? null),
      catchError(() => of(null)),
      switchMap((ordenadorRegistradoRaw) => {
        const dia = (fecha: unknown) => String(fecha ?? '').slice(0, 10);
        const registradoEl = dia(fila.fecha_creacion);
        const esRegistroOrdenador =
          ordenadorRegistradoRaw?.rol_id != null &&
          (!registradoEl ||
            (dia(ordenadorRegistradoRaw.fecha_inicio) <= registradoEl &&
              registradoEl <= (dia(ordenadorRegistradoRaw.fecha_fin) || '9999-12-31')) ||
            Number(ordenadorRegistradoRaw.id) === valor);

        const rolId = esRegistroOrdenador
          ? Number(ordenadorRegistradoRaw.rol_id)
          : valor;

        return this.obtenerOrdenadorActual(rolId, cache).pipe(
          map((vigenteRaw) => {
            const registrado = esRegistroOrdenador
              ? this.mapearOrdenador(ordenadorRegistradoRaw, hoy)
              : null;
            const vigente = vigenteRaw ? this.mapearOrdenador(vigenteRaw, hoy) : null;

            const cambioDetectado = Boolean(
              registrado &&
                vigente &&
                registrado.id !== null &&
                vigente.id !== null &&
                registrado.id !== vigente.id
            );

            const efectivo = registrado ?? vigente;
            const vencido = efectivo?.estadoVigencia === 'vencido';

            return {
              registrado,
              vigente,
              cambioDetectado,
              vencido,
            };
          })
        );
      })
    );
  }

  private obtenerOrdenadorActual(
    rolId: number,
    cache?: CacheConsultasLote
  ): Observable<any | null> {
    if (cache?.ordenadoresActuales.has(rolId)) {
      return cache.ordenadoresActuales.get(rolId)!;
    }
    const peticion$ = this.ordenadoresSupervisoresService
      .getOrdenadorActuales(rolId)
      .pipe(
        map((res: any) => (res?.Status === 200 ? (res?.Data?.[0] ?? null) : null)),
        catchError(() => of(null)),
        shareReplay(1)
      );
    cache?.ordenadoresActuales.set(rolId, peticion$);
    return peticion$;
  }

  private mapearOrdenador(raw: any, hoy: Date): DatosOrdenadorResumen {
    const fechaInicio = raw?.fecha_inicio ? String(raw.fecha_inicio) : null;
    const fechaFin = raw?.fecha_fin ? String(raw.fecha_fin) : null;
    const idNum = Number(raw?.id);
    const rolNum = Number(raw?.rol_id);
    return {
      id: Number.isFinite(idNum) && idNum > 0 ? idNum : null,
      rolId: Number.isFinite(rolNum) && rolNum > 0 ? rolNum : null,
      nombre: String(raw?.nombre_ordenador ?? '').trim() || 'No identificado',
      cargo: String(raw?.rol_nombre ?? '').trim() || 'Ordenador del gasto',
      documento: String(raw?.documento ?? '').trim(),
      fechaInicio,
      fechaFin,
      fechaFinTexto: formatearFechaVigencia(fechaFin),
      estadoVigencia: clasificarVigencia(fechaFin, hoy),
    };
  }

  private resolverValidacionSupervisores(
    filas: SupervisorToSave[],
    errorCrud: boolean,
    hoy: Date,
    cache?: CacheConsultasLote
  ): Observable<ValidacionSupervisor[]> {
    if (errorCrud || filas.length === 0) {
      return of([]);
    }
    return forkJoin(
      filas.map((fila) => {
        const depId = Number(fila.dependencia_id);
        const docGuardado = String(fila.documento ?? '').trim();
        const depValida = Number.isFinite(depId) && depId > 0 ? depId : null;

        const depNombre$ = depValida
          ? this.obtenerNombreDependencia(depValida, fila.dependencia_legado, cache)
          : of(fila.dependencia_legado || 'Dependencia no registrada');

        const vigente$ = depValida
          ? this.obtenerSupervisorVigente(String(depValida), cache)
          : of(null);

        return forkJoin({ depNombre: depNombre$, vigenteRaw: vigente$ }).pipe(
          map(({ depNombre, vigenteRaw }) => {
            const docVigente = String(vigenteRaw?.documento ?? '').trim();
            const cambioDetectado = Boolean(
              docGuardado && docVigente && docGuardado !== docVigente
            );
            const coincide = Boolean(vigenteRaw) && (!docGuardado || docGuardado === docVigente);

            const fechaInicio = coincide ? (vigenteRaw?.fecha_inicio ?? null) : null;
            const fechaFin = coincide ? (vigenteRaw?.fecha_fin ?? null) : null;
            const estadoVigencia = coincide
              ? clasificarVigencia(fechaFin, hoy)
              : 'sin_fecha';

            const registrado: DatosSupervisorResumen = {
              dependenciaId: depValida,
              dependenciaNombre: depNombre || `Dependencia ${depValida ?? ''}`.trim(),
              nombre: coincide
                ? String(vigenteRaw?.nombre ?? '').trim() || 'Supervisor asignado'
                : docGuardado
                  ? `Documento registrado: ${docGuardado}`
                  : 'Supervisor registrado',
              cargo: coincide
                ? String(vigenteRaw?.cargo ?? '').trim() || fila.cargo_legado || 'Supervisor'
                : fila.cargo_legado || 'Supervisor',
              documento: docGuardado || docVigente,
              fechaInicio,
              fechaFin,
              fechaFinTexto: formatearFechaVigencia(fechaFin),
              estadoVigencia,
            };

            const vigente: DatosSupervisorResumen | null = vigenteRaw
              ? {
                  dependenciaId: depValida,
                  dependenciaNombre: depNombre || `Dependencia ${depValida ?? ''}`.trim(),
                  nombre: String(vigenteRaw.nombre ?? '').trim() || 'No identificado',
                  cargo: String(vigenteRaw.cargo ?? '').trim() || 'Supervisor',
                  documento: docVigente,
                  fechaInicio: vigenteRaw.fecha_inicio ?? null,
                  fechaFin: vigenteRaw.fecha_fin ?? null,
                  fechaFinTexto: formatearFechaVigencia(vigenteRaw.fecha_fin),
                  estadoVigencia: clasificarVigencia(vigenteRaw.fecha_fin, hoy),
                }
              : null;

            const vencido =
              registrado.estadoVigencia === 'vencido' ||
              (!cambioDetectado && vigente?.estadoVigencia === 'vencido');

            return {
              registrado,
              vigente,
              cambioDetectado,
              vencido,
            };
          })
        );
      })
    );
  }

  private obtenerSupervisorVigente(
    dependenciaId: string,
    cache?: CacheConsultasLote
  ): Observable<SupervisorData | null> {
    if (cache?.supervisoresPorDep.has(dependenciaId)) {
      return cache.supervisoresPorDep.get(dependenciaId)!;
    }
    const peticion$ = this.ordenadoresSupervisoresService
      .getSupervisoresDependencia(dependenciaId)
      .pipe(
        map((res) => (res?.Success && res?.Data?.length > 0 ? res.Data[0] : null)),
        catchError(() => of(null)),
        shareReplay(1)
      );
    cache?.supervisoresPorDep.set(dependenciaId, peticion$);
    return peticion$;
  }

  private obtenerNombreDependencia(
    dependenciaId: number,
    fallback?: string | null,
    cache?: CacheConsultasLote
  ): Observable<string | null> {
    if (cache?.dependenciasNombre.has(dependenciaId)) {
      return cache.dependenciasNombre.get(dependenciaId)!;
    }
    const peticion$ = this.midService.getDependencia(dependenciaId).pipe(
      map((dep) => dep?.nombre || fallback || `Dependencia ${dependenciaId}`),
      catchError(() => of(fallback || `Dependencia ${dependenciaId}`)),
      shareReplay(1)
    );
    cache?.dependenciasNombre.set(dependenciaId, peticion$);
    return peticion$;
  }
}
