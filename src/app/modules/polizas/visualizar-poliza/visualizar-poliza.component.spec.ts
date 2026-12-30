import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';

import { VisualizarPolizaComponent } from './visualizar-poliza.component';
import { ModalDetallePolizaComponent } from './modal-detalle-poliza/modal-detalle-poliza.component';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { PermisoEdicionService } from 'src/app/services/permiso-edicion.service';
import { PolizasService } from 'src/app/services/polizas.service';
import {
  commonPolizasTestImports,
  commonPolizasTestSchemas,
  mockMatSnackBar,
  mockMatDialog,
} from 'src/app/testing/angular-testbed.helpers';

describe('VisualizarPolizaComponent', () => {
  let component: VisualizarPolizaComponent;
  let fixture: ComponentFixture<VisualizarPolizaComponent>;
  let contratoGeneralCrudService: jest.Mocked<Partial<ContratoGeneralCrudService>>;
  let polizasService: jest.Mocked<Partial<PolizasService>>;
  let contratoMidService: { getContratos: jest.Mock };
  let permisos: { roles: jest.Mock };
  let snackBar: ReturnType<typeof mockMatSnackBar>;
  let dialog: ReturnType<typeof mockMatDialog>;

  beforeEach(async () => {
    contratoGeneralCrudService = {
      getContratosPorVigencia: jest.fn().mockReturnValue(of({ Data: [] })),
    };
    polizasService = {
      getAmparosContratoMid: jest.fn().mockReturnValue(of({ Data: [] })),
    };
    contratoMidService = { getContratos: jest.fn().mockReturnValue(of({ Data: [] })) };
    permisos = { roles: jest.fn().mockResolvedValue(['ABOGADO_CONTRATACION_RECTOR']) };
    snackBar = mockMatSnackBar();
    dialog = mockMatDialog();

    await TestBed.configureTestingModule({
      declarations: [VisualizarPolizaComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        { provide: ContratoGeneralCrudService, useValue: contratoGeneralCrudService },
        { provide: PolizasService, useValue: polizasService },
        { provide: ContratoGeneralMidService, useValue: contratoMidService },
        { provide: PermisoEdicionService, useValue: permisos },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VisualizarPolizaComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  const cargar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  describe('cargarContratos (ngOnInit)', () => {
    it('agrega los ids de las 3 vigencias y consulta amparos por cada contrato', async () => {
      (contratoGeneralCrudService.getContratosPorVigencia as jest.Mock)
        .mockReturnValueOnce(of({ Data: [1] }))
        .mockReturnValueOnce(of({ Data: [2] }))
        .mockReturnValueOnce(of({ Data: [] }));
      (polizasService.getAmparosContratoMid as jest.Mock).mockImplementation((id: number) =>
        of({ Data: [{ poliza_id: id === 1 ? 10 : null, amparo: 'Cumplimiento' }] })
      );

      await cargar();

      expect(contratoGeneralCrudService.getContratosPorVigencia).toHaveBeenCalledTimes(3);
      expect(component.dataSource.data).toEqual([
        { contratoId: '1', tienePoliza: true, amparos: ['Cumplimiento'] },
        { contratoId: '2', tienePoliza: false, amparos: ['Cumplimiento'] },
      ]);
      expect(component.isLoading).toBe(false);
    });

    it('sin contratos en ninguna vigencia no llama a getAmparosContratoMid', async () => {
      (contratoGeneralCrudService.getContratosPorVigencia as jest.Mock).mockReturnValue(
        of({ Data: [] })
      );

      await cargar();

      expect(polizasService.getAmparosContratoMid).not.toHaveBeenCalled();
      expect(component.dataSource.data).toEqual([]);
    });

    it('error en una vigencia aporta [] para esa vigencia sin romper el resto', async () => {
      (contratoGeneralCrudService.getContratosPorVigencia as jest.Mock)
        .mockReturnValueOnce(throwError(() => new Error('falla 2024')))
        .mockReturnValueOnce(of({ Data: [2] }))
        .mockReturnValueOnce(of({ Data: [] }));
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [] })
      );

      await cargar();

      expect(component.dataSource.data).toEqual([
        { contratoId: '2', tienePoliza: false, amparos: [] },
      ]);
    });

    it('error puntual de getAmparosContratoMid para un contrato cae a tienePoliza:false sin amparos', async () => {
      (contratoGeneralCrudService.getContratosPorVigencia as jest.Mock)
        .mockReturnValueOnce(of({ Data: [1] }))
        .mockReturnValueOnce(of({ Data: [] }))
        .mockReturnValueOnce(of({ Data: [] }));
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        throwError(() => new Error('mid caído'))
      );

      await cargar();

      expect(component.dataSource.data).toEqual([
        { contratoId: '1', tienePoliza: false, amparos: [] },
      ]);
    });
  });

  describe.each(['JEFE_DEPENDENCIA', 'ASISTENTE_DEPENDENCIA'])('lista para %s', (rol) => {
    beforeEach(() => permisos.roles.mockResolvedValue([rol]));

    it('sale del MID y no consulta el CRUD', async () => {
      contratoMidService.getContratos.mockReturnValue(of({ Data: [{ id: 5 }] }));
      (polizasService.getAmparosContratoMid as jest.Mock).mockReturnValue(
        of({ Data: [{ poliza_id: 9, amparo: 'Cumplimiento' }] })
      );

      await cargar();

      expect(contratoMidService.getContratos).toHaveBeenCalledTimes(1);
      expect(contratoGeneralCrudService.getContratosPorVigencia).not.toHaveBeenCalled();
      expect(component.dataSource.data).toEqual([
        { contratoId: '5', tienePoliza: true, amparos: ['Cumplimiento'] },
      ]);
    });

    it('recorre todas las páginas', async () => {
      const pagina = (desde: number, cantidad: number) =>
        of({ Data: Array.from({ length: cantidad }, (_, i) => ({ id: desde + i })) });
      contratoMidService.getContratos
        .mockReturnValueOnce(pagina(1, 100))
        .mockReturnValueOnce(pagina(101, 3));

      await cargar();

      expect(contratoMidService.getContratos.mock.calls.map(([p]) => p.offset)).toEqual([0, 100]);
      expect(component.dataSource.data).toHaveLength(103);
    });

    it('muestra el motivo cuando el MID rechaza la consulta', async () => {
      contratoMidService.getContratos.mockReturnValue(
        throwError(() => ({ status: 403, error: { Message: 'Motivo del MID' } }))
      );

      await cargar();

      expect(snackBar.open).toHaveBeenCalledWith('Motivo del MID', 'Cerrar', expect.anything());
      expect(component.dataSource.data).toEqual([]);
      expect(component.isLoading).toBe(false);
    });
  });

  it('verDetalles abre el ModalDetallePolizaComponent con el contratoId', () => {
    fixture.detectChanges();

    component.verDetalles({ contratoId: '2024-001', tienePoliza: true, amparos: [] });

    expect(dialog.open).toHaveBeenCalledWith(
      ModalDetallePolizaComponent,
      expect.objectContaining({ data: { contratoId: '2024-001' } })
    );
  });
});
