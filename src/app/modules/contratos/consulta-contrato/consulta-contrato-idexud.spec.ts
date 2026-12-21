import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { FormBuilder } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ConsultaContratoComponent } from './consulta-contrato.component';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { MinutaDocumentoService } from 'src/app/services/minuta-documento.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';

// Los estados nuevos de IDEXUD aún no existen en Parámetros (id 0): se simulan sus ids.
jest.mock('src/environments/environment', () => {
  const real = jest.requireActual('src/environments/environment').environment;
  return {
    environment: {
      ...real,
      ESTADOS_INTERNOS: {
        ...real.ESTADOS_INTERNOS,
        EN_REVISION_SUPERVISOR: 99001,
        APROBADO_SUPERVISOR: 99002,
        EN_REVISION_ABOGADO: 99003,
        APROBADO_ABOGADO: 99004,
        FIRMADO_JEFE: 99005,
      },
    },
  };
});

const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;
const EI = environment.ESTADOS_INTERNOS;

describe('listado de contratos: flujo de IDEXUD (matriz v5)', () => {
  let component: ConsultaContratoComponent;
  const contratoEn = (estado: number): any => ({
    id: 42,
    unidad_ejecutora_id: IDEXUD,
    estados: { estado_interno_parametro_id: estado },
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ConsultaContratoComponent],
      imports: [RouterTestingModule],
      providers: [
        FormBuilder,
        { provide: AlertService, useValue: {} },
        { provide: MatDialog, useValue: {} },
        { provide: ParametrosService, useValue: {} },
        { provide: ContratoGeneralMidService, useValue: {} },
        { provide: MinutaDocumentoService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: RolService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(ConsultaContratoComponent).componentInstance;
  });

  it('el abogado(a) envía a revisión del supervisor y declina desde BORRADOR y RECHAZADO (E2, E3, E19, E20)', () => {
    component.rolActivo = 'ABOGADO';
    component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];

    [EI.BORRADOR, EI.RECHAZADO].forEach((estado) => {
      const acciones = component.getAccionesPorRolYEstado(contratoEn(estado));
      expect(acciones).toEqual(expect.arrayContaining(['Enviar Revisión Supervisor', 'Declinar']));
      expect(acciones).not.toContain('Enviar Aprobación Jefe OC');
    });
  });

  it('el abogado(a) revisa la minuta firmada en EN_REVISION_ABOGADO y APROBADO_ABOGADO (E13, E14, E15)', () => {
    component.rolActivo = 'ABOGADO';
    component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];
    [EI.EN_REVISION_ABOGADO, EI.APROBADO_ABOGADO].forEach((estado) =>
      expect(component.getAccionesPorRolYEstado(contratoEn(estado))).toContain('Revisar Contrato')
    );
  });

  it('el supervisor revisa en sus estados y no en los de otros actores (E4–E6, E10–E12)', () => {
    component.roles = ['SUPERVISOR'];
    component.determinarRolInicial();
    expect(component.rolActivo).toBe('SUPERVISOR');

    [EI.EN_REVISION_SUPERVISOR, EI.APROBADO_SUPERVISOR].forEach((estado) =>
      expect(component.getAccionesPorRolYEstado(contratoEn(estado))).toContain('Revisar Contrato')
    );
    [EI.EN_FIRMA_CONTRATISTA, EI.EN_REVISION_ABOGADO].forEach((estado) =>
      expect(component.getAccionesPorRolYEstado(contratoEn(estado))).not.toContain('Revisar Contrato')
    );
  });

  it('el contratista firma en EN_FIRMA_CONTRATISTA y puede declinar desde RECHAZADO (E7, E20)', () => {
    component.rolActivo = 'PROVEEDOR';
    component.roles = ['PROVEEDOR'];
    expect(component.getAccionesPorRolYEstado(contratoEn(EI.EN_FIRMA_CONTRATISTA))).toContain('Revisar Contrato');
    expect(component.getAccionesPorRolYEstado(contratoEn(EI.RECHAZADO))).toContain('Declinar');
    const rectoria = { ...contratoEn(EI.RECHAZADO), unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA };
    expect(component.getAccionesPorRolYEstado(rectoria)).not.toContain('Declinar');
  });

  it('el jefe aprueba y firma en EN_REVISION_JEFE (E16)', () => {
    component.rolActivo = 'JEFE';
    component.roles = ['JEFE_CONTRATACION_IDEXUD'];
    expect(component.getAccionesPorRolYEstado(contratoEn(EI.EN_REVISION_JEFE))).toContain('Revisar Contrato');
  });
});
