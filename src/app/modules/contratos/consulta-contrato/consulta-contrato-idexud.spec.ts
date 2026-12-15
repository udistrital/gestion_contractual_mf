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
        EN_REVISION_PROYECTO: 99001,
        APROBADO_PROYECTO: 99002,
        EN_REVISION_ABOGADO: 99003,
        AJUSTE_DOCUMENTOS: 99004,
        EN_REVISION_FINANCIERA: 99005,
      },
    },
  };
});

const IDEXUD = environment.UNIDADES_EJECUTORAS.IDEXUD;
const EI = environment.ESTADOS_INTERNOS;

describe('listado de contratos: flujo de IDEXUD (matriz E1–E18)', () => {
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

  it('el abogado(a) envía a revisión del proyecto desde BORRADOR y RECHAZADO, y solo declina desde RECHAZADO (E2, E18)', () => {
    component.rolActivo = 'ABOGADO';
    component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];

    const borrador = component.getAccionesPorRolYEstado(contratoEn(EI.BORRADOR));
    expect(borrador).toContain('Enviar Revisión Proyecto');
    expect(borrador).not.toContain('Enviar Aprobación Jefe OC');
    expect(borrador).not.toContain('Declinar');

    const rechazado = component.getAccionesPorRolYEstado(contratoEn(EI.RECHAZADO));
    expect(rechazado).toEqual(expect.arrayContaining(['Enviar Revisión Proyecto', 'Declinar']));
  });

  it('el abogado(a) revisa la documentación en EN_REVISION_ABOGADO (E10, E13)', () => {
    component.rolActivo = 'ABOGADO';
    component.roles = ['ABOGADO_CONTRATACION_IDEXUD'];
    expect(component.getAccionesPorRolYEstado(contratoEn(EI.EN_REVISION_ABOGADO))).toContain('Revisar Contrato');
  });

  it('el Responsable del proyecto revisa en sus estados y no en los de otros actores', () => {
    component.roles = ['RESPONSABLE_PROYECTO_IDEXUD'];
    component.determinarRolInicial();
    expect(component.rolActivo).toBe('RESPONSABLE_PROYECTO');

    [EI.EN_REVISION_PROYECTO, EI.APROBADO_PROYECTO, EI.FIRMADO_CONTRATISTA, EI.AJUSTE_DOCUMENTOS].forEach((estado) =>
      expect(component.getAccionesPorRolYEstado(contratoEn(estado))).toContain('Revisar Contrato')
    );
    expect(component.getAccionesPorRolYEstado(contratoEn(EI.EN_REVISION_ABOGADO))).not.toContain(
      'Revisar Contrato'
    );
  });

  it('el Área Financiera revisa en EN_REVISION_FINANCIERA (E14)', () => {
    component.roles = ['FINANCIERA_CONTRATACION_IDEXUD'];
    component.determinarRolInicial();
    expect(component.rolActivo).toBe('FINANCIERA');
    expect(component.getAccionesPorRolYEstado(contratoEn(EI.EN_REVISION_FINANCIERA))).toContain('Revisar Contrato');
  });

  it('el jefe revisa en EN_REVISION_JEFE y firma el RP en APROBADO_JEFE (E15, E17)', () => {
    component.rolActivo = 'JEFE';
    component.roles = ['JEFE_CONTRATACION_IDEXUD'];
    [EI.EN_REVISION_JEFE, EI.APROBADO_JEFE].forEach((estado) =>
      expect(component.getAccionesPorRolYEstado(contratoEn(estado))).toContain('Revisar Contrato')
    );
  });
});
