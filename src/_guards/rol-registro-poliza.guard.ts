import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AlertService } from 'src/app/services/alert.service';
import { UserService } from 'src/app/services/user.service';
import { ROLES_REGISTRO_POLIZA } from 'src/app/modules/polizas/sesion-poliza';

/**
 * Registrar póliza es del abogado de contratación (#447): el MID exige ese rol en POST y
 * PUT /polizas. El jefe y el supervisor entran por Consultar pólizas, donde ven el estado
 * del acta y sus acciones. Complementa a authGuard (menú de Configuración).
 */
export const rolRegistroPolizaGuard: CanActivateFn = async () => {
  const userService = inject(UserService);
  const alertService = inject(AlertService);
  const router = inject(Router);

  let roles: string[] = [];
  try {
    roles = await userService.getUserRoles();
  } catch {
    roles = [];
  }
  if (roles.some((rol) => ROLES_REGISTRO_POLIZA.includes(rol))) {
    return true;
  }
  alertService.showErrorAlert(
    'Registrar pólizas es del abogado de contratación. Consulte la póliza para revisar su acta.',
    'Acceso prohibido'
  );
  return router.createUrlTree(['/gestion-contractual/polizas/consultar']);
};
