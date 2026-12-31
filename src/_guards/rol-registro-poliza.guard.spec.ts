import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { rolRegistroPolizaGuard } from './rol-registro-poliza.guard';
import { UserService } from 'src/app/services/user.service';
import { AlertService } from 'src/app/services/alert.service';

describe('rolRegistroPolizaGuard', () => {
  const userService = { getUserRoles: jest.fn() };
  const alertService = { showErrorAlert: jest.fn() };
  const arbol = {} as UrlTree;
  const router = { createUrlTree: jest.fn().mockReturnValue(arbol) };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: userService },
        { provide: AlertService, useValue: alertService },
        { provide: Router, useValue: router },
      ],
    });
  });

  const ejecutar = () =>
    TestBed.runInInjectionContext(() => rolRegistroPolizaGuard({} as any, {} as any));

  it.each(['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD'])(
    'deja registrar al %s',
    async (rol) => {
      userService.getUserRoles.mockResolvedValue([rol]);
      await expect(ejecutar()).resolves.toBe(true);
    }
  );

  it('al jefe (u otro rol) lo lleva a consultar pólizas', async () => {
    userService.getUserRoles.mockResolvedValue(['JEFE_CONTRATACION_RECTOR']);

    await expect(ejecutar()).resolves.toBe(arbol);
    expect(router.createUrlTree).toHaveBeenCalledWith(['/gestion-contractual/polizas/consultar']);
    expect(alertService.showErrorAlert).toHaveBeenCalled();
  });

  it('sin sesión no deja registrar', async () => {
    userService.getUserRoles.mockRejectedValue(new Error('sin usuario'));
    await expect(ejecutar()).resolves.toBe(arbol);
  });
});
