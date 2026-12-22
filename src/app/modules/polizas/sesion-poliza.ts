import { environment } from 'src/environments/environment';
import { UserService } from 'src/app/services/user.service';

/**
 * Usuario y rol de la sesión para las pólizas (#447). No hay valores por defecto: si la
 * sesión no tiene el usuario o el rol, se informa y no se envía nada.
 */
export const MENSAJE_SIN_USUARIO =
  'No se encontró el usuario de la sesión. Cierre sesión e ingrese de nuevo.';

/** Rol que registra y edita pólizas en cada unidad ejecutora (el mismo que exige el MID). */
export const ROL_ABOGADO_POR_UNIDAD: Readonly<Record<number, string>> = {
  [environment.UNIDADES_EJECUTORAS.RECTORIA]: 'ABOGADO_CONTRATACION_RECTOR',
  [environment.UNIDADES_EJECUTORAS.IDEXUD]: 'ABOGADO_CONTRATACION_IDEXUD',
};

export const ROLES_REGISTRO_POLIZA: ReadonlyArray<string> = Object.values(ROL_ABOGADO_POR_UNIDAD);

export const esUnidadConFlujoPoliza = (unidad: number | null | undefined): boolean =>
  Number(unidad) === environment.UNIDADES_EJECUTORAS.RECTORIA;

export class ErrorSesionPoliza extends Error {}

/** persona_id de la sesión; lanza ErrorSesionPoliza si no está. */
export async function usuarioDeSesion(userService: UserService): Promise<number> {
  let id: number | null = null;
  try {
    id = await userService.getPersonaId();
  } catch {
    id = null;
  }
  if (!Number.isInteger(id) || (id as number) <= 0) {
    throw new ErrorSesionPoliza(MENSAJE_SIN_USUARIO);
  }
  return id as number;
}

/** Rol de abogado de la unidad del contrato, si el usuario lo tiene. */
export async function rolRegistroDeSesion(
  userService: UserService,
  unidadEjecutoraId: number | null
): Promise<string> {
  const rol = unidadEjecutoraId ? ROL_ABOGADO_POR_UNIDAD[unidadEjecutoraId] : undefined;
  if (!rol) {
    throw new ErrorSesionPoliza(
      'La unidad ejecutora del contrato no tiene definido el registro de pólizas.'
    );
  }
  let roles: string[] = [];
  try {
    roles = await userService.getUserRoles();
  } catch {
    roles = [];
  }
  if (!roles.includes(rol)) {
    throw new ErrorSesionPoliza(
      'Su usuario no tiene el rol de abogado de la unidad ejecutora del contrato.'
    );
  }
  return rol;
}
