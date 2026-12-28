import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ContratoGeneralCrudService } from './contrato-general-crud.service';
import { RolService } from './rol.service';
import { UserService } from './user.service';

const { RECTORIA, IDEXUD } = environment.UNIDADES_EJECUTORAS;

const ROL_ABOGADO_POR_UNIDAD: Readonly<Record<number, string>> = {
  [RECTORIA]: 'ABOGADO_CONTRATACION_RECTOR',
  [IDEXUD]: 'ABOGADO_CONTRATACION_IDEXUD',
};

const ROL_JEFE_POR_UNIDAD: Readonly<Record<number, string>> = {
  [RECTORIA]: 'JEFE_CONTRATACION_RECTOR',
  [IDEXUD]: 'JEFE_CONTRATACION_IDEXUD',
};

export interface DatosEdicion {
  roles: ReadonlyArray<string>;
  personaId: number | null;
  unidadId: number;
  creadorId: number | null;
}

export function esJefeDeLaUnidad(roles: ReadonlyArray<string>, unidadId: number): boolean {
  const rol = ROL_JEFE_POR_UNIDAD[Number(unidadId)];
  return !!rol && roles.includes(rol);
}

export function esAbogadoDeLaUnidad(roles: ReadonlyArray<string>, unidadId: number): boolean {
  const rol = ROL_ABOGADO_POR_UNIDAD[Number(unidadId)];
  return !!rol && roles.includes(rol);
}

export function esEstadoEditableContrato(estadoId: number | null | undefined): boolean {
  return (
    estadoId == null ||
    estadoId === environment.ESTADOS_INTERNOS.BORRADOR ||
    estadoId === environment.ESTADOS_INTERNOS.RECHAZADO
  );
}

export function puedeEditarContrato({ roles, personaId, unidadId, creadorId }: DatosEdicion): boolean {
  if (esJefeDeLaUnidad(roles, unidadId)) return true;
  return esAbogadoDeLaUnidad(roles, unidadId) && !!creadorId && !!personaId && creadorId === personaId;
}

const idValido = (valor: unknown): number | null => {
  const id = Number(valor);
  return Number.isInteger(id) && id > 0 ? id : null;
};

@Injectable({
  providedIn: 'root',
})
export class PermisoEdicionService {
  private readonly crud = inject(ContratoGeneralCrudService);
  private readonly rolService = inject(RolService);
  private readonly userService = inject(UserService);

  async creador(contrato: { id: number; usuario_id?: number | null }): Promise<number | null> {
    const propio = idValido(contrato.usuario_id);
    if (propio) return propio;
    const respuesta = await firstValueFrom(
      this.crud.getEstados({
        query: `contrato_general_id.id:${contrato.id}`,
        sortby: 'id',
        order: 'asc',
        limit: 1,
      })
    );
    const estados = respuesta?.Data;
    return idValido(Array.isArray(estados) ? estados[0]?.usuario_id : null);
  }

  async estadoActual(contratoId: number): Promise<number | null> {
    const respuesta = await firstValueFrom(
      this.crud.getEstados({
        query: `contrato_general_id.id:${contratoId},actual:true,activo:true`,
        sortby: 'fecha_creacion,id',
        order: 'desc',
        limit: 1,
      })
    );
    const estados = respuesta?.Data;
    return idValido(Array.isArray(estados) ? estados[0]?.estado_interno_parametro_id : null);
  }

  /** Lanza error si no se puede consultar el contrato. */
  async contratoConCreador(contratoId: number): Promise<{ unidadId: number; creadorId: number | null }> {
    const respuesta = await firstValueFrom(this.crud.get(contratoId));
    const data = respuesta?.Data ?? respuesta;
    const contrato = Array.isArray(data) ? data[0] : data;
    const unidadId = idValido(contrato?.unidad_ejecutora_id);
    if (!unidadId) throw new Error('Contrato sin unidad ejecutora');
    const roles = await this.roles();
    const creadorId = esJefeDeLaUnidad(roles, unidadId) ? null : await this.creador({ ...contrato, id: contratoId });
    return { unidadId, creadorId };
  }

  async personaId(): Promise<number | null> {
    return idValido(await this.userService.getPersonaId().catch(() => null));
  }

  async roles(): Promise<string[]> {
    if (!(this.rolService.getRol() ?? []).length) {
      await this.rolService.cargarRol().catch(() => undefined);
    }
    return this.rolService.getRol() ?? [];
  }
}
