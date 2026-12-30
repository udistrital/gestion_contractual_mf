import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { AlertService } from 'src/app/services/alert.service';
import {
  esEstadoEditableContrato,
  PermisoEdicionService,
  puedeEditarContrato,
} from 'src/app/services/permiso-edicion.service';
import { consultaPorDependencia } from 'src/app/utils/supervisor-dependencia';

export const MENSAJE_CONTRATO_NO_CONSULTADO =
  'No se pudo consultar el contrato, por eso no se puede editar. Intente de nuevo más tarde.';

export const MENSAJE_SIN_PERMISO_EDICION =
  'Solo pueden editar este contrato el abogado(a) que lo registró y el jefe de contratación de su unidad ejecutora.';

export const MENSAJE_ESTADO_NO_EDITABLE =
  'Solo se pueden editar contratos en estado Borrador o Rechazado.';

export const edicionContratoGuard: CanActivateFn = async (route: ActivatedRouteSnapshot) => {
  const permisos = inject(PermisoEdicionService);
  const alertService = inject(AlertService);
  const router = inject(Router);
  const aConsulta = () => router.createUrlTree(['/gestion-contractual/contratos/consultar']);

  const roles = await permisos.roles();
  if (consultaPorDependencia(roles)) {
    alertService.showErrorAlert(MENSAJE_SIN_PERMISO_EDICION, 'No puede editar este contrato');
    return aConsulta();
  }

  const contratoId = Number(route.paramMap.get('contratoId'));
  let datos: { unidadId: number; creadorId: number | null };
  let estadoId: number | null;
  try {
    if (!(contratoId > 0)) throw new Error('Id de contrato inválido');
    [datos, estadoId] = await Promise.all([
      permisos.contratoConCreador(contratoId),
      permisos.estadoActual(contratoId),
    ]);
  } catch {
    alertService.showErrorAlert(MENSAJE_CONTRATO_NO_CONSULTADO, 'No se puede editar el contrato');
    return aConsulta();
  }

  if (!esEstadoEditableContrato(estadoId)) {
    alertService.showErrorAlert(MENSAJE_ESTADO_NO_EDITABLE, 'No puede editar este contrato');
    return aConsulta();
  }

  const personaId = await permisos.personaId();
  if (puedeEditarContrato({ roles, personaId, ...datos })) {
    return true;
  }
  alertService.showErrorAlert(MENSAJE_SIN_PERMISO_EDICION, 'No puede editar este contrato');
  return aConsulta();
};
