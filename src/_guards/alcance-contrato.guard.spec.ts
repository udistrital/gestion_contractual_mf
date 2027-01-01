import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
} from '@angular/router';
import { of, throwError } from 'rxjs';
import { CONTRATOS_ROUTES } from 'src/app/modules/contratos/contratos-routing.module';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { PermisoEdicionService } from 'src/app/services/permiso-edicion.service';
import {
  MENSAJE_ALCANCE_NO_VERIFICADO,
  MENSAJE_OTRA_DEPENDENCIA,
  TITULO_ACCESO_DENEGADO,
  alcanceContratoGuard,
} from './alcance-contrato.guard';

describe('alcanceContratoGuard', () => {
  let get: jest.Mock;
  let showErrorAlert: jest.Mock;

  const ejecutar = (roles: string[], respuesta: unknown) => {
    get = jest.fn().mockReturnValue(respuesta);
    showErrorAlert = jest.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: AlertService, useValue: { showErrorAlert } },
        { provide: ContratoGeneralMidService, useValue: { get } },
        { provide: PermisoEdicionService, useValue: { roles: jest.fn().mockResolvedValue(roles) } },
      ],
    });
    return TestBed.runInInjectionContext(() =>
      alcanceContratoGuard(
        { paramMap: convertToParamMap({ contratoId: '7' }) } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot
      )
    ) as Promise<boolean | UrlTree>;
  };

  const esConsulta = (resultado: boolean | UrlTree) =>
    resultado instanceof UrlTree &&
    TestBed.inject(Router).serializeUrl(resultado) === '/gestion-contractual/contratos/consultar';

  it.each(['JEFE_DEPENDENCIA', 'ASISTENTE_DEPENDENCIA'])(
    '%s entra al contrato que el MID le entrega',
    async (rol) => {
      expect(await ejecutar([rol], of({ Success: true, Data: { id: 7 } }))).toBe(true);
      expect(get).toHaveBeenCalledWith(7);
      expect(showErrorAlert).not.toHaveBeenCalled();
    }
  );

  it('con 403 muestra acceso denegado y vuelve a la consulta', async () => {
    const resultado = await ejecutar(['JEFE_DEPENDENCIA'], throwError(() => ({ status: 403 })));
    expect(esConsulta(resultado)).toBe(true);
    expect(showErrorAlert).toHaveBeenCalledWith(MENSAJE_OTRA_DEPENDENCIA, TITULO_ACCESO_DENEGADO);
  });

  it('si el MID falla tampoco abre la vista', async () => {
    const resultado = await ejecutar(['JEFE_DEPENDENCIA'], throwError(() => ({ status: 502 })));
    expect(esConsulta(resultado)).toBe(true);
    expect(showErrorAlert).toHaveBeenCalledWith(MENSAJE_ALCANCE_NO_VERIFICADO, 'Error');
  });

  it.each([
    'JEFE_CONTRATACION_RECTOR',
    'ABOGADO_CONTRATACION_IDEXUD',
    'ORDENADOR_DEL_GASTO',
    'PROVEEDOR',
    'SUPERVISOR',
  ])('%s entra sin la consulta adicional', async (rol) => {
    expect(await ejecutar([rol], throwError(() => ({ status: 403 })))).toBe(true);
    expect(get).not.toHaveBeenCalled();
  });

  it.each(['documentos/:contratoId', 'detalle/:contratoId'])('protege la ruta %s', (path) => {
    expect(CONTRATOS_ROUTES.find((ruta) => ruta.path === path)?.canActivate).toContain(
      alcanceContratoGuard
    );
  });
});
