import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';

import { DatosBasicosComponent } from './datos-basicos.component';
import { PolizasService } from 'src/app/services/polizas.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';
import {
  commonPolizasTestImports,
  commonPolizasTestSchemas,
} from 'src/app/testing/angular-testbed.helpers';

jest.mock('sweetalert2', () => ({
  __esModule: true,
  default: { fire: jest.fn() },
}));

describe('DatosBasicosComponent', () => {
  let component: DatosBasicosComponent;
  let fixture: ComponentFixture<DatosBasicosComponent>;
  let polizasService: jest.Mocked<Partial<PolizasService>>;
  let userService: { getPersonaId: jest.Mock; getUserRoles: jest.Mock };
  const RECTORIA = environment.UNIDADES_EJECUTORAS.RECTORIA;
  const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;

  const polizaExistente = {
    id: 42,
    numero_poliza: 'P-001',
    fecha_inicio: '2026-01-01',
    fecha_fin: '2026-12-31',
    fecha_expedicion: '2025-12-01',
    fecha_aprobacion: '2025-12-05',
    entidad_aseguradora_id: 1,
    descripcion: 'desc',
  };

  beforeEach(async () => {
    (Swal.fire as jest.Mock).mockClear();
    polizasService = {
      getPolizaPorContrato: jest.fn().mockReturnValue(of({ Data: [] })),
      postPoliza: jest.fn().mockReturnValue(of({ Data: { id: 1 } })),
      putPoliza: jest.fn().mockReturnValue(of({ Data: { id: 42 } })),
    };
    userService = {
      getPersonaId: jest.fn().mockResolvedValue(77),
      getUserRoles: jest
        .fn()
        .mockResolvedValue(['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD']),
    };

    await TestBed.configureTestingModule({
      declarations: [DatosBasicosComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        { provide: PolizasService, useValue: polizasService },
        { provide: UserService, useValue: userService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DatosBasicosComponent);
    component = fixture.componentInstance;
    component.unidadEjecutoraId = RECTORIA;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  function fillFormValido() {
    component.polizaForm.patchValue({
      numero_poliza: 'P-002',
      fecha_inicio: new Date('2026-01-01'),
      fecha_fin: new Date('2026-12-31'),
      fecha_expedicion: new Date('2025-12-01'),
      fecha_aprobacion: new Date('2025-12-05'),
      entidad_aseguradora_id: 1,
      descripcion: 'desc',
    });
  }

  describe('setter contratoId / cargarPoliza', () => {
    it('resetea polizaId y el form al cambiar de contrato', () => {
      component.polizaId = 99;
      component.contratoId = '5';

      expect(component.polizaId).toBeNull();
      expect(component.polizaForm.get('numero_poliza')?.value).toBeNull();
    });

    it('precarga el form y emite polizaGuardada si existe póliza activa', () => {
      (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(
        of({ Data: [polizaExistente] })
      );
      const emitted: number[] = [];
      component.polizaGuardada.subscribe((id) => emitted.push(id));

      component.contratoId = '5';

      expect(polizasService.getPolizaPorContrato).toHaveBeenCalledWith(5);
      expect(component.polizaId).toBe(42);
      expect(component.polizaForm.get('numero_poliza')?.value).toBe('P-001');
      expect(emitted).toEqual([42]);
      expect(component.isLoading).toBe(false);
    });

    it('emite el número guardado de la póliza para identificarla en el acta (#447)', () => {
      (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(
        of({ Data: [polizaExistente] })
      );
      const numeros: (string | null)[] = [];
      component.numeroPolizaGuardado.subscribe((n) => numeros.push(n));

      component.contratoId = '5';

      expect(numeros).toEqual(['P-001']);
    });

    it('precarga las fechas con el mismo día guardado en el CRUD', () => {
      (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(
        of({ Data: [polizaExistente] })
      );

      component.contratoId = '5';

      const dia = (campo: string) => {
        const fecha: Date = component.polizaForm.get(campo)?.value;
        return [fecha.getFullYear(), fecha.getMonth() + 1, fecha.getDate()];
      };
      expect(dia('fecha_inicio')).toEqual([2026, 1, 1]);
      expect(dia('fecha_fin')).toEqual([2026, 12, 31]);
      expect(dia('fecha_expedicion')).toEqual([2025, 12, 1]);
      expect(dia('fecha_aprobacion')).toEqual([2025, 12, 5]);
    });

    it('no emite ni asigna polizaId si Data[0] no existe', () => {
      (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(
        of({ Data: [] })
      );
      const emitted: number[] = [];
      component.polizaGuardada.subscribe((id) => emitted.push(id));

      component.contratoId = '5';

      expect(component.polizaId).toBeNull();
      expect(emitted).toEqual([]);
    });

    it('error en cargarPoliza limpia isLoading sin romper', () => {
      (polizasService.getPolizaPorContrato as jest.Mock).mockReturnValue(
        throwError(() => new Error('network'))
      );

      component.contratoId = '5';

      expect(component.isLoading).toBe(false);
      expect(component.polizaId).toBeNull();
    });
  });

  describe('onSubmit', () => {
    it('no llama al service si el form es inválido', async () => {
      component.contratoId = '5';

      await component.onSubmit();

      expect(polizasService.postPoliza).not.toHaveBeenCalled();
      expect(polizasService.putPoliza).not.toHaveBeenCalled();
    });

    it('no llama al service si no hay contratoId', async () => {
      fillFormValido();

      await component.onSubmit();

      expect(polizasService.postPoliza).not.toHaveBeenCalled();
    });

    it('POST con fechas ISO y el usuario y rol de la sesión (#447)', async () => {
      component.contratoId = '5';
      fillFormValido();

      await component.onSubmit();

      expect(polizasService.postPoliza).toHaveBeenCalledWith(
        expect.objectContaining({
          contrato_general_id: 5,
          numero_poliza: 'P-002',
          fecha_inicio: expect.stringMatching(/^2026-01-01/),
          fecha_fin: expect.any(String),
          fecha_aprobacion: expect.stringMatching(/^2025-12-05/),
          usuario_id: 77,
          usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
        })
      );
      expect(polizasService.putPoliza).not.toHaveBeenCalled();
    });

    it('IDEXUD envía los campos nuevos con su propio rol', async () => {
      component.unidadEjecutoraId = IDEXUD;
      component.contratoId = '5';
      fillFormValido();

      await component.onSubmit();

      expect(polizasService.postPoliza).toHaveBeenCalledWith(
        expect.objectContaining({ usuario_id: 77, usuario_rol: 'ABOGADO_CONTRATACION_IDEXUD' })
      );
    });

    it('PUT cuando ya existe polizaId, también con usuario y rol', async () => {
      component.contratoId = '5';
      component.polizaId = 42;
      fillFormValido();

      await component.onSubmit();

      expect(polizasService.putPoliza).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          numero_poliza: 'P-002',
          usuario_id: 77,
          usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
        })
      );
      expect(polizasService.postPoliza).not.toHaveBeenCalled();
    });

    it('sin usuario en la sesión muestra error y no envía nada (sin valores por defecto)', async () => {
      userService.getPersonaId.mockRejectedValue(new Error('sin persona_id'));
      component.contratoId = '5';
      fillFormValido();

      await component.onSubmit();

      expect(polizasService.postPoliza).not.toHaveBeenCalled();
      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({ icon: 'error', text: expect.stringContaining('usuario de la sesión') })
      );
    });

    it('sin el rol de abogado de la unidad muestra error y no envía nada', async () => {
      userService.getUserRoles.mockResolvedValue(['JEFE_CONTRATACION_RECTOR']);
      component.contratoId = '5';
      fillFormValido();

      await component.onSubmit();

      expect(polizasService.postPoliza).not.toHaveBeenCalled();
      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({ icon: 'error', text: expect.stringContaining('rol de abogado') })
      );
    });

    it('en ACTA_REGISTRADA avisa antes y no actualiza si el usuario cancela', async () => {
      (Swal.fire as jest.Mock).mockResolvedValueOnce({ isConfirmed: false });
      component.contratoId = '5';
      component.polizaId = 42;
      component.estado = 'ACTA_REGISTRADA';
      fillFormValido();

      await component.onSubmit();

      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({ icon: 'warning', text: expect.stringContaining('de nuevo') })
      );
      expect(polizasService.putPoliza).not.toHaveBeenCalled();
    });

    it('en ACTA_REGISTRADA, confirmado, informa que el acta quedó desactualizada', async () => {
      (Swal.fire as jest.Mock).mockResolvedValueOnce({ isConfirmed: true });
      (polizasService.putPoliza as jest.Mock).mockReturnValue(
        of({ Data: { id: 42, acta_desactualizada: true } })
      );
      component.contratoId = '5';
      component.polizaId = 42;
      component.estado = 'ACTA_REGISTRADA';
      fillFormValido();
      const emitted: number[] = [];
      component.polizaGuardada.subscribe((id) => emitted.push(id));

      await component.onSubmit();

      expect(polizasService.putPoliza).toHaveBeenCalled();
      expect(Swal.fire).toHaveBeenLastCalledWith(
        expect.objectContaining({ text: expect.stringContaining('acta quedó desactualizada') })
      );
      expect(emitted).toEqual([42]);
    });

    it('solo lectura: deshabilita el formulario y no envía', async () => {
      component.contratoId = '5';
      fillFormValido();
      component.editable = false;

      await component.onSubmit();

      expect(component.polizaForm.disabled).toBe(true);
      expect(polizasService.postPoliza).not.toHaveBeenCalled();

      component.editable = true;
      expect(component.polizaForm.enabled).toBe(true);
    });

    it('bloquea el doble clic: un solo envío mientras se guarda', async () => {
      component.contratoId = '5';
      fillFormValido();

      await Promise.all([component.onSubmit(), component.onSubmit()]);

      expect(polizasService.postPoliza).toHaveBeenCalledTimes(1);
    });

    it('éxito muestra Swal de éxito y emite polizaGuardada con el id de la respuesta', async () => {
      component.contratoId = '5';
      fillFormValido();
      const emitted: number[] = [];
      component.polizaGuardada.subscribe((id) => emitted.push(id));

      await component.onSubmit();

      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({ icon: 'success' })
      );
      expect(emitted).toEqual([1]);
    });

    it('al guardar emite el número de la póliza guardada (#447)', async () => {
      component.contratoId = '5';
      fillFormValido();
      const numeros: (string | null)[] = [];
      component.numeroPolizaGuardado.subscribe((n) => numeros.push(n));

      await component.onSubmit();

      expect(numeros).toEqual([component.polizaForm.get('numero_poliza')?.value]);
    });

    it('error muestra Swal de error con el mensaje del MID', async () => {
      (polizasService.postPoliza as jest.Mock).mockReturnValue(
        throwError(() => ({
          status: 409,
          message: 'Conflict',
          details: { Message: 'El contrato 5 no está en MINUTA_APROBADA' },
        }))
      );
      component.contratoId = '5';
      fillFormValido();

      await component.onSubmit();

      expect(Swal.fire).toHaveBeenCalledWith(
        expect.objectContaining({
          icon: 'error',
          text: expect.stringContaining('no está en MINUTA_APROBADA'),
        })
      );
    });
  });

  describe('ngOnDestroy', () => {
    it('hace unsubscribe de la subscripción interna', () => {
      const sub = (component as any).subscription;
      const spy = jest.spyOn(sub, 'unsubscribe');

      component.ngOnDestroy();

      expect(spy).toHaveBeenCalled();
    });
  });
});
