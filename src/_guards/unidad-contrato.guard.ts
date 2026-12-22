import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { UnidadesPermitidasService } from 'src/app/services/unidades-permitidas.service';

export const MENSAJE_UNIDAD_NO_CONSULTADA =
  'No se pudo consultar la unidad ejecutora del contrato, por eso no se puede editar. Intente de nuevo más tarde.';

export const MENSAJE_UNIDAD_SIN_ROL =
  'El contrato pertenece a una unidad ejecutora en la que su usuario no tiene rol. Solo puede editarlo un usuario de esa unidad.';

/**
 * #450: la edición solo se abre si el usuario tiene rol en la unidad ejecutora del contrato,
 * también al entrar por URL. Si no se puede consultar la unidad, no deja editar.
 * Regla supuesta, pendiente de confirmar; el MID hoy no valida rol ni unidad.
 */
export const unidadContratoGuard: CanActivateFn = async (route: ActivatedRouteSnapshot) => {
  const contratos = inject(ContratoGeneralCrudService);
  const unidades = inject(UnidadesPermitidasService);
  const alertService = inject(AlertService);
  const router = inject(Router);
  const aConsulta = () => router.createUrlTree(['/gestion-contractual/contratos/consultar']);

  const contratoId = Number(route.paramMap.get('contratoId'));
  let unidadContrato = 0;
  if (contratoId > 0) {
    try {
      const respuesta = await firstValueFrom(contratos.get(contratoId));
      const data = respuesta?.Data ?? respuesta;
      const contrato = Array.isArray(data) ? data[0] : data;
      unidadContrato = Number(contrato?.unidad_ejecutora_id) || 0;
    } catch {
      unidadContrato = 0;
    }
  }

  if (!unidadContrato) {
    alertService.showErrorAlert(MENSAJE_UNIDAD_NO_CONSULTADA, 'No se puede editar el contrato');
    return aConsulta();
  }

  const permitidas = await unidades.obtenerIdsEdicion();
  if (permitidas.includes(unidadContrato)) {
    return true;
  }

  alertService.showErrorAlert(MENSAJE_UNIDAD_SIN_ROL, 'Unidad ejecutora no autorizada');
  return aConsulta();
};
