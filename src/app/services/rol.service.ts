import { Injectable } from '@angular/core';
import { ImplicitAutenticationService } from './implicit_autentication.service';
import { UserService } from './user.service';

const ROLES_VALIDOS = [
  'JEFE_CONTRATACION_RECTOR',
  'JEFE_CONTRATACION_IDEXUD',
  'ABOGADO_CONTRATACION_RECTOR',
  'ABOGADO_CONTRATACION_IDEXUD',
  'SUPERVISOR',
  'ORDENADOR_DEL_GASTO',
  'PROVEEDOR',
  'CONTRATISTA',
  'ADMIN_ARGO',
];

@Injectable({
  providedIn: 'root',
})
export class RolService {
  private roles: string[] = [];

  constructor(
    private autenticationService: ImplicitAutenticationService,
    private userService: UserService
  ) { }

  async cargarRol() {
    const rolesObtenidos: any = await this.autenticationService.getRole();
    this.roles = ROLES_VALIDOS.filter((rol) => rolesObtenidos.includes(rol));
  }

  /**
   * Roles de la sesión guardada en localStorage, de donde salen también el token y persona_id.
   * No usa la copia en memoria de cargarRol(). Devuelve [] si no se pueden leer.
   */
  async rolesDeSesion(): Promise<string[]> {
    const roles = await this.userService.getUserRoles().catch(() => [] as string[]);
    return ROLES_VALIDOS.filter((rol) => roles.includes(rol));
  }

  getRol(): string[] {
    return this.roles;
  }
}
