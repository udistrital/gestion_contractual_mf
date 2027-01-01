import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { PermisoEdicionService } from 'src/app/services/permiso-edicion.service';
import { consultaPorDependencia } from 'src/app/utils/supervisor-dependencia';

export const TITULO_ACCESO_DENEGADO = 'Acceso denegado';

export const MENSAJE_OTRA_DEPENDENCIA =
  'No puede consultar este contrato: no pertenece a su dependencia.';

export const MENSAJE_ALCANCE_NO_VERIFICADO =
  'No se pudo verificar si el contrato pertenece a su dependencia. Intente de nuevo más tarde.';

/** El MID decide si el contrato es de la dependencia del usuario; la vista no se carga antes. */
export const alcanceContratoGuard: CanActivateFn = async (route: ActivatedRouteSnapshot) => {
  const permisos = inject(PermisoEdicionService);
  const contratosMid = inject(ContratoGeneralMidService);
  const alertService = inject(AlertService);
  const router = inject(Router);

  if (!consultaPorDependencia(await permisos.roles())) return true;

  try {
    const respuesta = await firstValueFrom(
      contratosMid.get(Number(route.paramMap.get('contratoId')))
    );
    if (respuesta?.Success) return true;
    throw respuesta;
  } catch (error: any) {
    if (error?.status === 403) {
      alertService.showErrorAlert(MENSAJE_OTRA_DEPENDENCIA, TITULO_ACCESO_DENEGADO);
    } else {
      alertService.showErrorAlert(MENSAJE_ALCANCE_NO_VERIFICADO, 'Error');
    }
    return router.createUrlTree(['/gestion-contractual/contratos/consultar']);
  }
};
