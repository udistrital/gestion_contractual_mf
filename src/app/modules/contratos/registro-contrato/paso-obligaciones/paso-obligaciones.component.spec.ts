import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { PasoObligacionesComponent } from './paso-obligaciones.component';
import { of } from 'rxjs';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { AlertService } from 'src/app/services/alert.service';

describe('PasoObligacionesComponent', () => {
  let component: PasoObligacionesComponent;
  let fixture: ComponentFixture<PasoObligacionesComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [PasoObligacionesComponent],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoObligacionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('PasoObligacionesComponent: lo escrito sin guardar al recargar el contrato (#450, D15)', () => {
  let component: PasoObligacionesComponent;
  let fixture: ComponentFixture<PasoObligacionesComponent>;
  let crud: { put: jest.Mock };

  const contrato = { id: 9, justificacion: 'Justificación guardada', objeto: 'Objeto guardado', actividades: '' } as any;
  const objeto = () => component.form.get('objetoContrato');
  const recargar = (datos: any) => {
    fixture.componentRef.setInput('contratoGeneral', datos);
    fixture.detectChanges();
  };

  beforeEach(() => {
    crud = { put: jest.fn().mockReturnValue(of({ Success: true, Data: { id: 9 } })) };
    TestBed.configureTestingModule({
      declarations: [PasoObligacionesComponent],
      providers: [
        { provide: ContratoGeneralCrudService, useValue: crud },
        {
          provide: AlertService,
          useValue: {
            showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
            showSuccessAlert: jest.fn(),
            showErrorAlert: jest.fn(),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoObligacionesComponent);
    component = fixture.componentInstance;
    recargar(contrato);
  });

  it('guardar otro paso no pisa el objeto escrito y sin guardar', () => {
    expect(objeto()?.value).toBe('Objeto guardado');
    objeto()?.setValue('Objeto escrito sin guardar');
    objeto()?.markAsDirty();
    recargar({ ...contrato, plazo_ejecucion: 8 });
    expect(objeto()?.value).toBe('Objeto escrito sin guardar');
    expect(component.form.get('justificacion')?.value).toBe('Justificación guardada');
  });

  it('después de guardar el paso, la recarga muestra lo guardado', async () => {
    objeto()?.setValue('Objeto nuevo');
    objeto()?.markAsDirty();
    component.form.get('actividades')?.setValue('Actividad 1');
    component.guardarObligaciones();
    await new Promise((resuelto) => setTimeout(resuelto));
    expect(crud.put).toHaveBeenCalledTimes(1);
    expect(component.form.dirty).toBe(false);
    recargar({ ...contrato, objeto: 'Objeto nuevo (guardado)' });
    expect(objeto()?.value).toBe('Objeto nuevo (guardado)');
  });

  it('otro contrato se carga aunque haya cambios sin guardar', () => {
    objeto()?.setValue('Objeto escrito sin guardar');
    objeto()?.markAsDirty();
    recargar({ id: 10, justificacion: 'J10', objeto: 'Objeto del 10', actividades: '' });
    expect(objeto()?.value).toBe('Objeto del 10');
  });
});
