import { Injectable, inject } from '@angular/core';
import { environment } from 'src/environments/environment';
import { RolService } from './rol.service';

/**
 * Regla de unidades ejecutoras para registrar (definida por el líder técnico
 * en udistrital/argo_documentacion#418):
 * - Jefe de contratación (Rectoría o IDEXUD): puede elegir cualquier unidad.
 * - Abogado de contratación: solo la unidad de su rol; si tiene los dos roles,
 *   las dos.
 * - Sin ninguno de esos roles: ninguna unidad (no puede registrar).
 * Si la pertenencia pasa a consultarse en un servicio, solo cambia este archivo.
 */
const ROLES_JEFE: ReadonlyArray<string> = ['JEFE_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_IDEXUD'];

const UNIDAD_POR_ROL_ABOGADO: ReadonlyArray<{ rol: string; unidadId: number }> = [
  { rol: 'ABOGADO_CONTRATACION_RECTOR', unidadId: environment.UNIDADES_EJECUTORAS.RECTORIA },
  { rol: 'ABOGADO_CONTRATACION_IDEXUD', unidadId: environment.UNIDADES_EJECUTORAS.IDEXUD },
];

/**
 * Regla supuesta para editar (#450, pendiente de confirmar con el líder técnico): solo
 * edita un contrato quien tiene rol de abogado o de jefe de contratación en la unidad
 * ejecutora de ese contrato. Solo protege el MF: el MID hoy no valida rol ni unidad.
 */
const UNIDAD_POR_ROL_EDICION: ReadonlyArray<{ rol: string; unidadId: number }> = [
  ...UNIDAD_POR_ROL_ABOGADO,
  { rol: 'JEFE_CONTRATACION_RECTOR', unidadId: environment.UNIDADES_EJECUTORAS.RECTORIA },
  { rol: 'JEFE_CONTRATACION_IDEXUD', unidadId: environment.UNIDADES_EJECUTORAS.IDEXUD },
];

/** Unidades ejecutoras en las que los roles dados pueden editar contratos, sin repetir. */
export function unidadesParaEditar(roles: ReadonlyArray<string>): number[] {
  return Array.from(
    new Set(UNIDAD_POR_ROL_EDICION.filter(({ rol }) => roles.includes(rol)).map(({ unidadId }) => unidadId))
  );
}

const TODAS_LAS_UNIDADES: ReadonlyArray<number> = [
  environment.UNIDADES_EJECUTORAS.RECTORIA,
  environment.UNIDADES_EJECUTORAS.IDEXUD,
];

export const MENSAJE_SIN_UNIDAD_PERMITIDA =
  'Su usuario no tiene una unidad ejecutora autorizada para registrar contratos. ' +
  'Solicite la asignación al administrador del sistema.';

/** Único punto que decide en qué unidades ejecutoras puede registrar el usuario. */
@Injectable({
  providedIn: 'root',
})
export class UnidadesPermitidasService {
  private readonly rolService = inject(RolService);

  /** true si el usuario es jefe de contratación (elige cualquier unidad). */
  esJefe(): boolean {
    const roles = this.rolService.getRol() ?? [];
    return roles.some((rol) => ROLES_JEFE.includes(rol));
  }

  /** Ids de Parámetros de las unidades permitidas, sin repetir. */
  async obtenerIds(): Promise<number[]> {
    await this.asegurarRoles();
    if (this.esJefe()) return [...TODAS_LAS_UNIDADES];
    const roles = this.rolService.getRol() ?? [];
    return Array.from(
      new Set(
        UNIDAD_POR_ROL_ABOGADO.filter(({ rol }) => roles.includes(rol)).map(({ unidadId }) => unidadId)
      )
    );
  }

  /** Unidades en las que el usuario puede editar contratos (ver `unidadesParaEditar`). */
  async obtenerIdsEdicion(): Promise<number[]> {
    await this.asegurarRoles();
    return unidadesParaEditar(this.rolService.getRol() ?? []);
  }

  /**
   * Deja del catálogo solo las unidades permitidas, en el orden del catálogo.
   * Al jefe se le deja el catálogo completo.
   */
  async filtrar<T>(catalogo: T[], idDe: (item: T) => number): Promise<T[]> {
    // obtenerIds() carga los roles si faltan; por eso va antes de esJefe().
    const permitidas = new Set(await this.obtenerIds());
    if (this.esJefe()) return [...catalogo];
    return catalogo.filter((item) => permitidas.has(Number(idDe(item))));
  }

  /**
   * Carga los roles si todavía no están (por ejemplo, al recargar con F5 directo
   * en /contratos/registrar antes de que AppComponent termine cargarRol()), igual
   * que ConsultaContratoComponent. Si la carga falla, no hay unidades permitidas.
   */
  private async asegurarRoles(): Promise<void> {
    if ((this.rolService.getRol() ?? []).length) return;
    try {
      await this.rolService.cargarRol();
    } catch {
      // Sin roles no se permite ninguna unidad.
    }
  }
}
