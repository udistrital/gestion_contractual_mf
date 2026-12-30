import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ModalAprobacionMasivaComponent } from './modal-aprobacion-masiva.component';
import { ContratoGeneral } from 'src/app/types/types';
import {
  ValidacionResponsablesContrato,
  ValidacionResponsablesService,
} from 'src/app/services/validacion-responsables.service';

describe('ModalAprobacionMasivaComponent', () => {
  let component: ModalAprobacionMasivaComponent;
  let fixture: ComponentFixture<ModalAprobacionMasivaComponent>;

  const mockDialogRef = {
    close: jest.fn(),
  };

  const mockContratos: ContratoGeneral[] = [
    {
      id: 1,
      unidad_ejecutora_id: 1,
      numero_contrato: 'CT-2026-001',
      vigencia: '2026',
      valor_pesos: 20000000,
      contratista: { nombre_completo: 'Representante de Prueba' },
    },
    {
      id: 2,
      unidad_ejecutora_id: 1,
      consecutivo_elaboracion: 'ELAB-2026-002',
      vigencia: '2026',
      valor_pesos: 35000000,
      contratista: { razon_social: 'Empresa Dos de Prueba SAS' },
    },
  ];

  const validacionDummy = (contratoId: number, ordenador: string, supervisor: string): ValidacionResponsablesContrato => ({
    contratoId,
    numeroContrato: `CT-${contratoId}`,
    ordenador: {
      registrado: {
        id: 1,
        rolId: 3,
        nombre: ordenador,
        cargo: 'Rector',
        documento: '1',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-12-31',
        fechaFinTexto: '31/12/2026',
        estadoVigencia: 'vigente',
      },
      vigente: null,
      cambioDetectado: false,
      vencido: false,
    },
    supervisores: [
      {
        registrado: {
          dependenciaId: 21,
          dependenciaNombre: 'Oficina',
          nombre: supervisor,
          cargo: 'Jefe',
          documento: '2',
          fechaInicio: '2026-01-01',
          fechaFin: '2027-01-31',
          fechaFinTexto: '31/01/2027',
          estadoVigencia: 'vigente',
        },
        vigente: null,
        cambioDetectado: false,
        vencido: false,
      },
    ],
    hayCambioOrdenador: false,
    hayCambioSupervisor: false,
    hayCambios: false,
    hayVencidos: false,
    yaFirmadoPorOrdenador: false,
    errorConsulta: false,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ModalAprobacionMasivaComponent],
      providers: [
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { contratos: mockContratos } },
        {
          provide: ValidacionResponsablesService,
          useValue: {
            validarLote: jest
              .fn()
              .mockReturnValue(
                of([
                  validacionDummy(1, 'Ana Ord', 'Carlos Sup'),
                  validacionDummy(2, 'Luis Ord', 'Marta Sup'),
                ])
              ),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalAprobacionMasivaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('debe crearse correctamente', () => {
    expect(component).toBeTruthy();
  });

  it('debe calcular el número total de contratos y el monto acumulado', () => {
    expect(component.totalContratos).toBe(2);
    expect(component.valorTotalLote).toBe(55000000);
    expect(component.valorTotalFormateado).toContain('55.000.000');
  });

  it('debe obtener número o consecutivo de contrato', () => {
    expect(component.getNumeroContrato(mockContratos[0])).toBe('CT-2026-001');
    expect(component.getNumeroContrato(mockContratos[1])).toBe('ELAB-2026-002');
  });

  it('debe obtener nombre o razón social del contratista', () => {
    expect(component.getNombreContratista(mockContratos[0])).toBe('Representante de Prueba');
    expect(component.getNombreContratista(mockContratos[1])).toBe('Empresa Dos de Prueba SAS');
  });

  it('debe cerrar con confirmado=false al cancelar', () => {
    component.cancelar();
    expect(mockDialogRef.close).toHaveBeenCalledWith({ confirmado: false });
  });

  it('debe bloquear confirmar hasta marcar OK en todos los contratos y mostrar responsables (#456)', () => {
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Ana Ord');
    expect(texto).toContain('Carlos Sup');
    expect(texto).toContain('31/12/2026');
    expect(texto).toContain('31/01/2027');

    component.observacion = 'VoBo favorable para trámite';
    expect(component.todosVerificados).toBe(false);
    component.confirmar();
    expect(mockDialogRef.close).not.toHaveBeenCalled();

    component.toggleVerificacion(mockContratos[0], 0);
    expect(component.todosVerificados).toBe(false);
    component.confirmar();
    expect(mockDialogRef.close).not.toHaveBeenCalled();

    component.toggleVerificacion(mockContratos[1], 1);
    expect(component.todosVerificados).toBe(true);
    component.confirmar();
    expect(mockDialogRef.close).toHaveBeenCalledWith({
      confirmado: true,
      observacion: 'VoBo favorable para trámite',
    });
  });

  it('debe manejar fallback cuando no hay contratos en data', () => {
    component.data = {} as any;
    expect(component.totalContratos).toBe(0);
    expect(component.valorTotalLote).toBe(0);
  });
});
