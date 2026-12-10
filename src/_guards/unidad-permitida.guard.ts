import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AlertService } from 'src/app/services/alert.service';
import {
  MENSAJE_SIN_UNIDAD_PERMITIDA,
  UnidadesPermitidasService,
} from 'src/app/services/unidades-permitidas.service';

/**
 * Impide acceder por URL directa a rutas de registro o edición de contratos si el
 * usuario autenticado no posee al menos una unidad ejecutora autorizada (Jefe de
 * Contratación o Abogado con unidad asignada).
 */
export const unidadPermitidaGuard: CanActivateFn = async () => {
  const unidadesPermitidas = inject(UnidadesPermitidasService);
  const alertService = inject(AlertService);
  const router = inject(Router);

  const ids = await unidadesPermitidas.obtenerIds();
  if (ids.length > 0) {
    return true;
  }

  alertService.showErrorAlert(MENSAJE_SIN_UNIDAD_PERMITIDA, 'Acceso prohibido');
  return router.createUrlTree(['/gestion-contractual/contratos/consultar']);
};
