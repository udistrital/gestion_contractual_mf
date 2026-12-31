import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';
import { PasoInfoGeneralComponent } from './paso-info-general.component';
import { ParametrosService } from 'src/app/services/parametros.service';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { RolService } from 'src/app/services/rol.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { encrypt } from 'src/app/utils/util-encrypt';
import { environment } from 'src/environments/environment';

const ABOGADO = 'ABOGADO_CONTRATACION_RECTOR';
const JEFE = 'JEFE_CONTRATACION_RECTOR';

/** Escribe la sesión en localStorage como lo hace el inicio de sesión del cliente raíz. */
function iniciarSesion(roles: string[], personaId: number) {
  localStorage.setItem(
    'user',
    btoa(JSON.stringify({ user: { role: [...roles, 'Internal/everyone'] }, userService: { role: [] } }))
  );
  localStorage.setItem('persona_id', encrypt(JSON.stringify(personaId)));
}

describe('PasoInfoGeneralComponent: roles de la sesión al registrar', () => {
  let fixture: ComponentFixture<PasoInfoGeneralComponent>;
  let component: PasoInfoGeneralComponent;
  let crud: Record<string, jest.Mock>;
  let mid: Record<string, jest.Mock>;
  let alertas: Record<string, jest.Mock>;

  async function montar() {
    mid = {
      postConsecutivo: jest.fn().mockReturnValue(of({ Success: true, Status: 200, Data: '27' })),
      postEstadoContrato: jest
        .fn()
        .mockReturnValue(of({ Success: true, Status: 201, Data: { estado: { id: 5 }, numero_contrato: null } })),
    };
    crud = {
      post: jest.fn().mockReturnValue(of({ Success: true, Status: 201, Data: { id: 42 } })),
      put: jest.fn(),
    };
    alertas = { showErrorAlert: jest.fn(), showSuccessAlert: jest.fn() };
    TestBed.configureTestingModule({
      declarations: [PasoInfoGeneralComponent],
      providers: [
        { provide: AlertService, useValue: alertas },
        {
          provide: ParametrosService,
          useValue: {
            getParametrosPorTipo: jest.fn().mockResolvedValue({}),
            getParametroPorPadreIdyTipoId: jest.fn().mockReturnValue([]),
          },
        },
        { provide: ContratoGeneralCrudService, useValue: crud },
        { provide: ContratoGeneralMidService, useValue: mid },
        { provide: VigenciaService, useValue: { vigenciaActualId: jest.fn().mockReturnValue(of(9001)) } },
        { provide: PolizasService, useValue: { getAmparos: jest.fn(), deleteAmparo: jest.fn() } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    // Equivale a AppComponent: los roles quedan en memoria al abrir la pestaña.
    await TestBed.inject(RolService).cargarRol();
    fixture = TestBed.createComponent(PasoInfoGeneralComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contratoGeneral', undefined);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resuelto) => setTimeout(resuelto));
    fixture.detectChanges();
    component.formInfoGeneral.get('unidadEjecutoraId')?.setValue(environment.UNIDADES_EJECUTORAS.RECTORIA);
    jest.spyOn(component.formInfoGeneral, 'invalid', 'get').mockReturnValue(false);
  }

  async function guardar() {
    component.guardarYContinuar();
    await new Promise((resuelto) => setTimeout(resuelto));
  }

  function noCreoNada() {
    expect(mid['postConsecutivo']).not.toHaveBeenCalled();
    expect(crud['post']).not.toHaveBeenCalled();
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
    expect(component.guardando()).toBe(false);
    expect(alertas['showErrorAlert']).toHaveBeenCalledWith(expect.any(String), 'Registro no permitido');
  }

  afterEach(() => {
    localStorage.removeItem('user');
    localStorage.removeItem('persona_id');
  });

  it('con la sesión sin cambios crea el contrato con el rol y el usuario de esa sesión', async () => {
    iniciarSesion([ABOGADO], 11);
    await montar();
    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledTimes(1);
    expect(crud['post']).toHaveBeenCalledWith(expect.objectContaining({ usuario_id: 11, usuario_rol: ABOGADO }));
    expect(mid['postEstadoContrato']).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ usuario_id: 11, usuario_rol: ABOGADO })
    );
  });

  it('si la sesión cambia de abogado a jefe con la pestaña abierta, no pide consecutivo ni crea el contrato', async () => {
    iniciarSesion([ABOGADO], 11);
    await montar();
    iniciarSesion([JEFE], 22);
    await guardar();
    noCreoNada();
  });

  it('si la sesión cambia de jefe a abogado con la pestaña abierta, crea con el rol y el usuario nuevos', async () => {
    iniciarSesion([JEFE], 22);
    await montar();
    iniciarSesion([ABOGADO], 11);
    await guardar();
    expect(mid['postConsecutivo']).toHaveBeenCalledTimes(1);
    expect(crud['post']).toHaveBeenCalledWith(expect.objectContaining({ usuario_id: 11, usuario_rol: ABOGADO }));
    expect(mid['postEstadoContrato']).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ usuario_id: 11, usuario_rol: ABOGADO })
    );
  });

  it('si no se pueden leer los roles de la sesión, no pide consecutivo ni crea el contrato', async () => {
    iniciarSesion([ABOGADO], 11);
    await montar();
    localStorage.setItem('user', 'no-es-base64');
    await guardar();
    noCreoNada();
  });
});
