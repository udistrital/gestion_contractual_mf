import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatStepper } from '@angular/material/stepper';
import { Subject, of } from 'rxjs';
import Swal from 'sweetalert2';
import { PasoClausulasParagrafosComponent } from './paso-clausulas-paragrafos.component';
import { ParametrosService } from 'src/app/services/parametros.service';
import { CdpsService } from 'src/app/services/cdps.service';
import { AlertService } from 'src/app/services/alert.service';
import { MinutasMidService } from 'src/app/services/minuta-mid.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { GestionContractualCrudService } from 'src/app/services/gestion-contractual-crud.service';
import { GestorDocumentalService } from 'src/app/services/gestor-documental.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';

jest.mock('sweetalert2', () => ({
  __esModule: true,
  default: { fire: jest.fn().mockResolvedValue({ isConfirmed: true }) },
}));

const BASE = environment.CLAUSULAS_PARAGRAFOS_SERVICE;
const PLANTILLA_SIN_FILTRO = `${BASE}plantilla-tipo-contratos/tipo-contrato/6545`;
const PLANTILLA = [
  {
    _id: 'c-1',
    nombre: 'Objeto del contrato.',
    descripcion: 'Objeto',
    predeterminado: true,
    es_editable: false,
    paragrafos: [{ _id: 'p-1', nombre: 'PARÁGRAFO.', descripcion: 'Detalle', predeterminado: false, es_editable: true }],
  },
  { _id: 'c-2', nombre: 'Valor del contrato.', descripcion: 'Valor', predeterminado: true, es_editable: true, paragrafos: [] },
];
const INDICES = [
  { Id: 1, Nombre: 'CLÁUSULA PRIMERA' },
  { Id: 2, Nombre: 'CLÁUSULA SEGUNDA' },
];

describe('PasoClausulasParagrafosComponent: carga del clausulado', () => {
  let fixture: ComponentFixture<PasoClausulasParagrafosComponent>;
  let component: PasoClausulasParagrafosComponent;
  let http: HttpTestingController;
  let indices$: Subject<unknown>;

  const esDeClausulas = (req: { url: string }) => req.url.startsWith(BASE);
  const posts = (id: number) => http.match((r) => r.method === 'POST' && r.url === `${BASE}contratos/${id}`);
  const gets = (url: string) => http.match((r) => r.method === 'GET' && r.url === url);

  /** Responde las consultas de plantilla pendientes hasta que no quede ninguna; devuelve las URL respondidas. */
  const responderCascada = (conPlantilla = true): string[] => {
    const respondidas: string[] = [];
    let pendientes: TestRequest[];
    while (
      (pendientes = http.match(
        (r) => r.method === 'GET' && esDeClausulas(r) && !r.url.startsWith(`${BASE}contratos/`)
      )).length
    ) {
      for (const req of pendientes) {
        respondidas.push(req.request.urlWithParams);
        if (conPlantilla && req.request.urlWithParams === PLANTILLA_SIN_FILTRO) {
          req.flush({ Success: true, Data: PLANTILLA });
        } else {
          req.flush({ Success: false }, { status: 404, statusText: 'Not Found' });
        }
      }
    }
    return respondidas;
  };

  const iniciar = (contrato: { id: number }, registroNuevo: boolean) => {
    fixture = TestBed.createComponent(PasoClausulasParagrafosComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('esRegistroNuevo', registroNuevo);
    fixture.componentRef.setInput('contratoGeneral', {
      tipo_contrato_id: 6545,
      unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA,
      ...contrato,
    });
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    (Swal.fire as jest.Mock).mockClear();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    indices$ = new Subject();

    TestBed.configureTestingModule({
      declarations: [PasoClausulasParagrafosComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ParametrosService,
          useValue: {
            get: (url: string) =>
              url.includes(`TipoParametroId:${environment.ENUMERACION_CLAUSULAS_ID}`)
                ? indices$
                : of({ Status: '200', Data: [] }),
          },
        },
        {
          provide: AlertService,
          useValue: {
            showAlert: jest.fn(),
            showSuccessAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
            showErrorAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
          },
        },
        { provide: MinutasMidService, useValue: { getMinutaPdf: jest.fn() } },
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: CdpsService, useValue: { getLocalCDP: jest.fn().mockReturnValue([]), cdp$: of([]) } },
        { provide: MatStepper, useValue: { _getStepLabelId: () => '', steps: { toArray: () => [] } } },
        { provide: GestionContractualCrudService, useValue: { getDocumentos: jest.fn().mockReturnValue(of({ Data: [] })) } },
        { provide: GestorDocumentalService, useValue: { getDocumento: jest.fn() } },
        { provide: PolizasService, useValue: { getAmparos: jest.fn().mockReturnValue(of({ Success: true, Data: [] })) } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
        {
          provide: ContratoGeneralCrudService,
          useValue: {
            getEstados: jest.fn().mockReturnValue(of({ Success: true, Data: [{ id: 1, estado_interno_parametro_id: 6799 }] })),
            getEspecificacionesTecnicas: jest.fn().mockReturnValue(of({ Success: true, Data: [] })),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  describe('registro nuevo', () => {
    beforeEach(() => {
      iniciar({ id: 16 }, true);
      indices$.next({ Data: INDICES });
    });

    it('carga la plantilla una sola vez y hace un solo POST aunque los índices lleguen durante la carga', () => {
      const respondidas = responderCascada();

      expect(respondidas.filter((u) => u === PLANTILLA_SIN_FILTRO)).toHaveLength(1);
      expect(posts(16)).toHaveLength(1);
      expect(component.clausulas.length).toBe(2);
    });

    it('no muestra alerta si el POST de la lista responde 409', () => {
      responderCascada();
      posts(16)[0].flush({ Success: false }, { status: 409, statusText: 'Conflict' });

      expect(Swal.fire).not.toHaveBeenCalled();
      expect(component.clausulas.length).toBe(2);
    });

    it('muestra la alerta si el POST de la lista responde 500', () => {
      responderCascada();
      posts(16)[0].flush({ Success: false }, { status: 500, statusText: 'Server Error' });

      expect(Swal.fire).toHaveBeenCalledTimes(1);
      expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ title: 'Error 500' }));
    });

    it('tras un 409, guardar deja en la lista existente la plantilla cargada', async () => {
      responderCascada();
      posts(16)[0].flush({ Success: false }, { status: 409, statusText: 'Conflict' });

      const guardado = (component as any).actualizarContrato(false) as Promise<boolean>;
      const put = http.expectOne((r) => r.method === 'PUT' && r.url === `${BASE}contratos/16`);
      expect(put.request.body.clausula_ids).toEqual(['c-1', 'c-2']);
      put.flush({ Success: true, Data: {} });

      await expect(guardado).resolves.toBe(true);
      expect(posts(16)).toHaveLength(0);
    });

    it('si la cascada no encuentra plantilla, usa el respaldo y libera la carga', () => {
      responderCascada(false);

      expect(component.clausulas.length).toBeGreaterThan(0);
      expect((component as any).cargandoContrato).toBe(false);
      expect(posts(16)).toHaveLength(0);
    });
  });

  it('si el contrato cambia durante la carga, carga el nuevo y no crea la lista del anterior', () => {
    iniciar({ id: 16 }, true);
    indices$.next({ Data: INDICES });

    fixture.componentRef.setInput('contratoGeneral', {
      id: 17,
      tipo_contrato_id: 6545,
      unidad_ejecutora_id: environment.UNIDADES_EJECUTORAS.RECTORIA,
    });
    fixture.detectChanges();
    responderCascada();

    expect(posts(16)).toHaveLength(0);
    expect(posts(17)).toHaveLength(1);
    expect(component.contratoId).toBe(17);
    expect(component.clausulas.length).toBe(2);
  });

  it('al reabrir un contrato guardado carga su lista una vez, sin plantilla ni POST', () => {
    iniciar({ id: 16 }, false);
    indices$.next({ Data: INDICES });

    const lista = gets(`${BASE}contratos/16`);
    expect(lista).toHaveLength(1);
    lista[0].flush({ Success: true, Data: PLANTILLA });

    expect(responderCascada()).toHaveLength(0);
    expect(posts(16)).toHaveLength(0);
    expect(component.clausulas.length).toBe(2);
    expect((component as any).cargandoContrato).toBe(false);
  });
});
