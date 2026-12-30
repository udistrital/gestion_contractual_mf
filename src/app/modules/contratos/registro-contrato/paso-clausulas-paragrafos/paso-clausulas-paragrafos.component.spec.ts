import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ParametrosService } from 'src/app/services/parametros.service';
import { CdpsService } from 'src/app/services/cdps.service';
import { ClausulasParagrafosService } from 'src/app/services/clausulas-paragrafos.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { AlertService } from 'src/app/services/alert.service';
import { MinutasMidService } from 'src/app/services/minuta-mid.service';
import { MatDialog } from '@angular/material/dialog';
import { PasoClausulasParagrafosComponent } from './paso-clausulas-paragrafos.component';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MatStepper } from '@angular/material/stepper';
import { Subject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { PdfViewerModalComponent } from 'src/app/shared/components/pdf-viewer-modal/pdf-viewer-modal.component';
import { ErrorMinuta } from 'src/app/types/types';
import { GestionContractualCrudService } from 'src/app/services/gestion-contractual-crud.service';
import { GestorDocumentalService } from 'src/app/services/gestor-documental.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';

const PDF = btoa('%PDF-1.4\n%%EOF\n');
const GUARDADO_FALLIDO =
  'No se pudieron guardar las cláusulas. La minuta no se generó para no mostrar datos desactualizados.';

describe('PasoClausulasParagrafosComponent', () => {
  let component: PasoClausulasParagrafosComponent;
  let fixture: ComponentFixture<PasoClausulasParagrafosComponent>;
  let mockCdpsService: any;
  let mockAlertService: any;
  let mockMinutasMidService: any;
  let mockDialog: any;
  let mockGestionCrud: { getDocumentos: jest.Mock };
  let mockGestor: { getDocumento: jest.Mock };

  beforeEach(() => {
    mockCdpsService = {
      getLocalCDP: jest.fn().mockReturnValue([]),
      cdp$: of([]),
    };

    mockAlertService = {
      showAlert: jest.fn(),
      showSuccessAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
      showSuccessChoiceAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
      showErrorAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
      showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
    };

    mockMinutasMidService = {
      getMinutaPdf: jest.fn().mockReturnValue(of(PDF)),
    };

    mockDialog = {
      open: jest.fn(),
    };

    // Minuta cargada en documentos-contratos (solo se consulta fuera de Borrador y Rechazado).
    mockGestionCrud = {
      getDocumentos: jest.fn().mockReturnValue(
        of({ Data: [{ id: 9, documento_enlace: 'uid-9', fecha_creacion: '2026-11-10T22:15:00Z' }] })
      ),
    };
    mockGestor = { getDocumento: jest.fn().mockReturnValue(of({ file: PDF })) };

    TestBed.configureTestingModule({
      declarations: [PasoClausulasParagrafosComponent],
      providers: [
        {
          provide: AlertService,
          useValue: mockAlertService,
        },
        {
          provide: MinutasMidService,
          useValue: mockMinutasMidService,
        },
        {
          provide: MatDialog,
          useValue: mockDialog,
        },
        {
          provide: ParametrosService,
          useValue: {
            get: () => of({ Status: '200', Data: [] }),
            post: () => of({ Status: '200' }),
          },
        },
        {
          provide: CdpsService,
          useValue: mockCdpsService,
        },
        {
          provide: MatStepper,
          useValue: { _getStepLabelId: () => '', steps: { toArray: () => [] } },
        },
        {
          provide: ClausulasParagrafosService,
          useValue: {
            get: jest.fn().mockReturnValue(of({ Success: true, Data: [] })),
            post: jest.fn().mockReturnValue(of({ Success: true, Data: {} })),
            put: jest.fn().mockReturnValue(of({ Success: true, Data: {} })),
            delete: jest.fn().mockReturnValue(of({ Success: true, Data: {} })),
          },
        },
        { provide: GestionContractualCrudService, useValue: mockGestionCrud },
        { provide: GestorDocumentalService, useValue: mockGestor },
        {
          provide: PolizasService,
          useValue: {
            getAmparos: jest.fn().mockReturnValue(of({ Success: true, Data: [] })),
          },
        },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(1) } },
        {
          provide: ContratoGeneralCrudService,
          useValue: {
            getEstados: jest.fn().mockReturnValue(
              of({ Success: true, Status: '200', Data: [{ id: 1, estado_interno_parametro_id: 1 }] })
            ),
            getEspecificacionesTecnicas: jest.fn().mockReturnValue(of({ Success: true, Data: [] })),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PasoClausulasParagrafosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('debe filtrar cláusulas según texto ingresado y permitir limpiar el filtro', () => {
    component.indices = [
      { Id: '1', Nombre: 'PRIMERA' },
      { Id: '2', Nombre: 'SEGUNDA' },
    ];
    component.clausulas.push(
      (component as any).crearClausulaFormGroup(
        {
          nombre: 'Objeto Contractual',
          descripcion: 'El contratista se compromete...',
          predeterminado: true,
          es_editable: false,
          paragrafos: [],
        },
        '1'
      )
    );
    component.clausulas.push(
      (component as any).crearClausulaFormGroup(
        {
          nombre: 'Plazo y Vigencia',
          descripcion: 'El plazo de ejecución...',
          predeterminado: false,
          es_editable: true,
          paragrafos: [],
        },
        '2'
      )
    );

    component.filtroClausulas = 'vigencia';
    expect(component.clausulasFiltradas.length).toBe(1);
    expect(component.clausulasFiltradas[0].control.get('nombre')?.value).toBe(
      'Plazo y Vigencia'
    );

    component.limpiarFiltro();
    expect(component.filtroClausulas).toBe('');
    expect(component.clausulasFiltradas.length).toBe(2);
  });

  it('debe seleccionar cláusula directamente si la actual no tiene modificaciones', () => {
    component.clausulaSeleccionadaIndex = 0;
    component.seleccionarClausula(1);
    expect(component.clausulaSeleccionadaIndex).toBe(1);
  });

  it('debe obtener el título compuesto de una cláusula', () => {
    component.indices = [{ Id: 'idx-1', Nombre: 'PRIMERA' }];
    component.clausulas.push(
      (component as any).crearClausulaFormGroup(
        {
          nombre: 'Objeto Contractual',
          descripcion: 'Texto descriptivo',
          predeterminado: true,
          es_editable: false,
          paragrafos: [],
        },
        'idx-1'
      )
    );

    const titulo = component.getTituloClausula(0);
    expect(titulo).toBe('PRIMERA: Objeto Contractual');
  });

  it('debe retornar clausulaActual según clausulaSeleccionadaIndex', () => {
    component.clausulas.push(
      (component as any).crearClausulaFormGroup(
        {
          nombre: 'Objeto Contractual',
          descripcion: 'Texto descriptivo',
          predeterminado: true,
          es_editable: false,
          paragrafos: [],
        },
        'idx-1'
      )
    );

    component.clausulaSeleccionadaIndex = 0;
    expect(component.clausulaActual).toBeTruthy();
    expect(component.clausulaActual?.get('nombre')?.value).toBe(
      'Objeto Contractual'
    );

    component.clausulaSeleccionadaIndex = 999;
    expect(component.clausulaActual).toBeNull();
  });

  describe('getIndicesDisponibles', () => {
    beforeEach(() => {
      component.indices = [
        { Id: '1', Nombre: 'CLÁUSULA PRIMERA' },
        { Id: '2', Nombre: 'CLÁUSULA SEGUNDA' },
        { Id: '3', Nombre: 'CLÁUSULA TERCERA' },
        { Id: '4', Nombre: 'CLÁUSULA CUARTA' },
        { Id: '5', Nombre: 'CLÁUSULA QUINTA' },
      ];
      component.clausulas.clear();
      // Cláusula 0: asignada a '1'
      component.clausulas.push(
        (component as any).crearClausulaFormGroup(
          { nombre: 'C1', descripcion: 'D1', predeterminado: true, es_editable: true, paragrafos: [] },
          '1'
        )
      );
      // Cláusula 1: asignada a '2'
      component.clausulas.push(
        (component as any).crearClausulaFormGroup(
          { nombre: 'C2', descripcion: 'D2', predeterminado: true, es_editable: true, paragrafos: [] },
          '2'
        )
      );
      // Cláusula 2: asignada a '4'
      component.clausulas.push(
        (component as any).crearClausulaFormGroup(
          { nombre: 'C3', descripcion: 'D3', predeterminado: true, es_editable: true, paragrafos: [] },
          '4'
        )
      );
    });

    it('debe excluir de la lista desplegable los índices ya seleccionados por otras cláusulas', () => {
      // Para la Cláusula 2 (que tiene el índice '4'):
      // Las otras cláusulas tienen '1' y '2'. Por tanto, '1' y '2' no deben aparecer.
      // Deben aparecer '3' (libre), '4' (su propio índice) y '5' (libre).
      const disponibles = component.getIndicesDisponibles(2);
      const idsDisponibles = disponibles.map((i) => i.Id);

      expect(idsDisponibles).toContain('4');
      expect(idsDisponibles).toContain('3');
      expect(idsDisponibles).toContain('5');
      expect(idsDisponibles).not.toContain('1');
      expect(idsDisponibles).not.toContain('2');
    });

    it('debe permitir ver todos los índices libres si la cláusula aún no tiene índice asignado', () => {
      // Nueva cláusula 3 sin índice
      component.clausulas.push(
        (component as any).crearClausulaFormGroup(
          { nombre: 'C4', descripcion: 'D4', predeterminado: false, es_editable: true, paragrafos: [] },
          ''
        )
      );

      const disponibles = component.getIndicesDisponibles(3);
      const idsDisponibles = disponibles.map((i) => i.Id);

      // '1', '2' y '4' están ocupados por las cláusulas 0, 1 y 2
      expect(idsDisponibles).not.toContain('1');
      expect(idsDisponibles).not.toContain('2');
      expect(idsDisponibles).not.toContain('4');
      // '3' y '5' están libres
      expect(idsDisponibles).toContain('3');
      expect(idsDisponibles).toContain('5');
    });

    it('debe retornar lista vacía si no hay catálogo de índices', () => {
      component.indices = [];
      expect(component.getIndicesDisponibles(0)).toEqual([]);
    });
  });

  describe('cláusula de plazo según la plantilla del tipo de contrato (#418)', () => {
    const textoRenderizado = (tipo: number) => {
      component.tipoContratoId = tipo;
      fixture.componentRef.setInput('contratoGeneral', { plazo_ejecucion: 6, unidad_ejecutora_id: 6818 });
      component.unidadPlazoNombre = 'MESES';
      const plazo = (component as any)
        .obtenerClausulasPredeterminadasInstitucionales()
        .find((c: any) => c._id === 'clausula-def-plazo');
      const html: any = component.renderizarDescripcionClausula(plazo.descripcion);
      return html.changingThisBreaksApplicationSecurity || html.toString();
    };

    it.each([6539, 6544])('grupo a (tipo %d): "6 MESES calendario" contados desde la legalización', (tipo) => {
      expect(textoRenderizado(tipo)).toBe(
        'El plazo de ejecución del Contrato será de 6 MESES calendario contados a partir de la legalización del contrato y firma del acta de inicio.'
      );
    });

    it.each([6537, 6538])('grupo b (tipo %d): contado desde la aprobación de las pólizas, con parágrafo', (tipo) => {
      expect(textoRenderizado(tipo)).toBe(
        'El plazo de ejecución del Contrato será de 6 MESES contado a partir de la fecha de aprobación de las respectivas pólizas. PARÁGRAFO. En el evento de la terminación del Contrato por cumplimiento del plazo pactado o por terminación bilateral EL CONTRATISTA está obligado a entregar a LA UNIVERSIDAD los documentos y demás elementos recibidos y producidos para el cumplimiento del objeto contractual.'
      );
    });

    it.each([6543, 6545, 6546])('grupo c (tipo %d): contado desde los requisitos de ejecución', (tipo) => {
      expect(textoRenderizado(tipo)).toBe(
        'El plazo de ejecución del Contrato es 6 MESES contado a partir del cumplimiento de los requisitos de ejecución.'
      );
    });

    it('sin unidad cargada la vista previa muestra solo el número', () => {
      fixture.componentRef.setInput('contratoGeneral', { plazo_ejecucion: 6 });
      component.unidadPlazoNombre = null;
      const html: any = component.renderizarDescripcionClausula('Plazo: {{plazo_ejecucion}}.');
      expect(html.changingThisBreaksApplicationSecurity).toBe('Plazo: 6.');
    });

    it('carga una sola vez el nombre de la unidad del plazo desde Parámetros', () => {
      const parametros = TestBed.inject(ParametrosService) as any;
      const get = jest.spyOn(parametros, 'get').mockReturnValue(of({ Data: { Id: 210, Nombre: 'MESES' } }));
      (component as any).cargarUnidadPlazo(210);
      (component as any).cargarUnidadPlazo(210);
      expect(get).toHaveBeenCalledTimes(1);
      expect(get).toHaveBeenCalledWith('parametro/210');
      expect(component.unidadPlazoNombre).toBe('MESES');
    });

    it('refresca la vista apenas llega la unidad y permite reintentar si la consulta falla', () => {
      const parametros = TestBed.inject(ParametrosService) as any;
      const detectChanges = jest.spyOn((component as any).cdr, 'detectChanges');
      const get = jest
        .spyOn(parametros, 'get')
        .mockReturnValueOnce(throwError(() => new Error('caído')))
        .mockReturnValueOnce(of({ Data: { Id: 210, Nombre: 'MESES' } }));

      (component as any).cargarUnidadPlazo(210);
      expect(component.unidadPlazoNombre).toBeNull();
      expect((component as any).unidadPlazoCargadaId).toBeNull();

      (component as any).cargarUnidadPlazo(210);
      expect(get).toHaveBeenCalledTimes(2);
      expect(component.unidadPlazoNombre).toBe('MESES');
      expect(detectChanges).toHaveBeenCalled();
    });
  });

  describe('renderizarDescripcionClausula', () => {
    it('debe interpolar el objeto y las actividades del contrato', () => {
      fixture.componentRef.setInput('contratoGeneral', {
        objeto: 'Prestar servicios de soporte técnico a la OATI.',
        actividades: '01. Mantenimiento correctivo.\n\n02. Mantenimiento preventivo.',
        unidad_ejecutora_id: 1,
      });

      const raw = 'CLÁUSULA: Objeto: {{objeto}}. Actividades: {{actividades}}';
      const renderedSafe: any = component.renderizarDescripcionClausula(raw);
      // Extraer string sanitizado
      const renderedStr = renderedSafe.changingThisBreaksApplicationSecurity || renderedSafe.toString();

      expect(renderedStr).toContain('Prestar servicios de soporte técnico a la OATI.');
      expect(renderedStr).toContain('01. Mantenimiento correctivo.');
      expect(renderedStr).toContain('02. Mantenimiento preventivo.');
      expect(renderedStr).not.toContain('{{objeto}}');
      expect(renderedStr).not.toContain('{{actividades}}');
    });

    it('debe renderizar tabla de especificaciones técnicas si existen y omitir bloque jinja si no existen', () => {
      const plantillaRaw =
        '{{objeto}}{% if especificaciones %}{% for especificacion in especificaciones %}{% endfor %}\nITEM DESCRIPCIÓN\n{% endif %}';

      // 1. Caso sin especificaciones
      component.especificacionesList = [];
      const resSinEsp: any = component.renderizarDescripcionClausula(plantillaRaw);
      const strSinEsp = resSinEsp.changingThisBreaksApplicationSecurity || resSinEsp.toString();
      expect(strSinEsp).not.toContain('{% if especificaciones %}');
      expect(strSinEsp).not.toContain('ITEM DESCRIPCIÓN');

      // 2. Caso con especificaciones
      component.especificacionesList = [
        {
          id: 1,
          descripcion: 'Licencia de software',
          cantidad: 2,
          valor_unitario: 5000000,
          valor_total: 10000000,
        },
      ];
      const resConEsp: any = component.renderizarDescripcionClausula(plantillaRaw);
      const strConEsp = resConEsp.changingThisBreaksApplicationSecurity || resConEsp.toString();
      expect(strConEsp).toContain('table-minuta-render');
      expect(strConEsp).toContain('Licencia de software');
      expect(strConEsp).toContain('TOTAL ESPECIFICACIONES:');
    });

    it('debe renderizar cláusula presupuestal en singular cuando hay un solo CDP', () => {
      mockCdpsService.getLocalCDP.mockReturnValue([
        {
          vigencia: '2024',
          numero_disponibilidad: '845',
          descripcion: 'SERVICIOS PERSONALES',
          valor_contratacion: 150000000,
          valor_a_tomar: 150000000,
        },
      ]);
      fixture.componentRef.setInput('contratoGeneral', {
        valor_pesos: 150000000,
        unidad_ejecutora_id: 1,
      });

      const plantillaRaw =
        'El valor corresponde a {{valorTexto}} ($ {{valorPesos}}). LA UNIVERSIDAD pagará con cargo al certificado de Disponibilidad Presupuestal No. {{numero_cdp_id}} del año {{vigencia_cdp}}. Rubro: {{rubro_cdp}}. El presente Contrato está sujeto a registro presupuestal.';

      const res: any = component.renderizarDescripcionClausula(plantillaRaw);
      const str = res.changingThisBreaksApplicationSecurity || res.toString();

      expect(str).toContain('845');
      expect(str).toContain('2024');
      expect(str).toContain('SERVICIOS PERSONALES');
      expect(str).toContain('150.000.000');
      expect(str).not.toContain('{{numero_cdp_id}}');
      expect(str).not.toContain('{{vigencia_cdp}}');
      expect(str).not.toContain('{{rubro_cdp}}');
    });

    it('debe estructurar cláusula presupuestal en plural con tabla detallada cuando hay múltiples CDPs', () => {
      const multiplesCdps = [
        {
          vigencia: '2024',
          numero_disponibilidad: '101',
          descripcion: 'RUBRO INFRAESTRUCTURA',
          valor_contratacion: 60000000,
          valor_a_tomar: 60000000,
        },
        {
          vigencia: '2024',
          numero_disponibilidad: '102',
          descripcion: 'RUBRO TECNOLOGÍA',
          valor_contratacion: 40000000,
          valor_a_tomar: 40000000,
        },
      ];

      mockCdpsService.getLocalCDP.mockReturnValue(multiplesCdps);
      fixture.componentRef.setInput('contratoGeneral', {
        valor_pesos: 100000000,
        unidad_ejecutora_id: 1,
      });

      const plantillaRaw =
        'El valor corresponde a {{valorTexto}} ($ {{valorPesos}}). LA UNIVERSIDAD pagará a EL CONTRATISTA el valor del presente Contrato con cargo al certificado de Disponibilidad Presupuestal No. {{numero_cdp_id}} del año {{vigencia_cdp}}. Rubro: {{rubro_cdp}}. El presente Contrato está sujeto a registro presupuestal y el pago de su valor a las apropiaciones presupuestales.';

      const res: any = component.renderizarDescripcionClausula(plantillaRaw);
      const str = res.changingThisBreaksApplicationSecurity || res.toString();

      // Debe adaptar la redacción a plural
      expect(str).toContain('con cargo a los siguientes Certificados de Disponibilidad Presupuestal:');
      // Debe incluir la tabla institucional de CDPs
      expect(str).toContain('table-cdps');
      expect(str).toContain('101');
      expect(str).toContain('102');
      expect(str).toContain('RUBRO INFRAESTRUCTURA');
      expect(str).toContain('RUBRO TECNOLOGÍA');
      expect(str).toContain('TOTAL PRESUPUESTADO:');
      expect(str).toContain('100.000.000');
    });
  });

  describe('Precarga de Cláusulas Guardadas en Editar Contrato', () => {
    it('debe solicitar contratos/:id y poblar clausulas cuando contratoGeneral se proporciona con ID', () => {
      const clausulasMock = [
        {
          _id: 'c-1',
          nombre: 'OBJETO CONTRACTUAL',
          descripcion: 'El contratista se obliga...',
          predeterminado: true,
          es_editable: false,
          paragrafos: [
            {
              _id: 'p-1',
              nombre: 'PARÁGRAFO 1',
              descripcion: 'Detalle del objeto',
              predeterminado: false,
              es_editable: true,
            },
          ],
        },
        {
          _id: 'c-2',
          nombre: 'VALOR DEL CONTRATO',
          descripcion: 'El valor asciende a...',
          predeterminado: true,
          es_editable: true,
          paragrafos: [],
        },
      ];

      const clausulasService = TestBed.inject(ClausulasParagrafosService);
      (clausulasService.get as jest.Mock).mockImplementation((url: string) => {
        if (url === 'contratos/2') {
          return of({ Success: true, Data: clausulasMock });
        }
        return of({ Success: true, Data: [] });
      });

      fixture.componentRef.setInput('contratoGeneral', {
        id: 2,
        tipo_contrato_id: 1,
        unidad_ejecutora_id: 6818,
      });
      fixture.detectChanges();

      expect(component.contratoId).toBe(2);
      expect(component.clausulas.length).toBe(2);
      expect(component.clausulas.at(0).get('nombre')?.value).toBe('OBJETO CONTRACTUAL');
      expect(component.clausulas.at(1).get('nombre')?.value).toBe('VALOR DEL CONTRATO');
      expect(component.clausulaSeleccionadaIndex).toBe(0);
    });

    it('debe manejar respuestas directas de tipo arreglo sin propiedad Success en contratos/:id', () => {
      const clausulasMock = [
        {
          _id: 'c-100',
          nombre: 'CLÁUSULA ESPECIAL AUDITORÍA',
          descripcion: 'Condiciones de auditoría',
          predeterminado: false,
          es_editable: true,
          paragrafos: [],
        },
      ];

      const clausulasService = TestBed.inject(ClausulasParagrafosService);
      (clausulasService.get as jest.Mock).mockImplementation((url: string) => {
        if (url === 'contratos/15') {
          return of(clausulasMock); // Retorno directo como array
        }
        return of([]);
      });

      fixture.componentRef.setInput('contratoGeneral', {
        id: 15,
        tipo_contrato_id: 2,
        unidad_ejecutora_id: 6818,
      });
      fixture.detectChanges();

      expect(component.contratoId).toBe(15);
      expect(component.clausulas.length).toBe(1);
      expect(component.clausulas.at(0).get('nombre')?.value).toBe('CLÁUSULA ESPECIAL AUDITORÍA');
    });

    it('debe cargar cláusulas predeterminadas oficiales cuando el contrato no tiene cláusulas ni plantilla en backend', () => {
      const clausulasService = TestBed.inject(ClausulasParagrafosService);
      (clausulasService.get as jest.Mock).mockReturnValue(of({ Success: true, Data: [] }));

      fixture.componentRef.setInput('contratoGeneral', {
        id: 99,
        tipo_contrato_id: 1,
        unidad_ejecutora_id: 6818,
      });
      fixture.detectChanges();

      expect(component.contratoId).toBe(99);
      expect(component.clausulas.length).toBe(11);
      expect(component.clausulas.at(0).get('nombre')?.value).toBe('OBJETO CONTRACTUAL');
      expect(component.clausulas.at(3).get('nombre')?.value).toContain('VALOR DEL CONTRATO');
      expect(component.clausulaSeleccionadaIndex).toBe(0);

      // Verificar que se guardaron en caché local para persistencia
      const cached = localStorage.getItem('clausulas_contrato_99');
      expect(cached).toBeTruthy();
      const parsed = JSON.parse(cached!);
      expect(parsed.length).toBe(11);
    });

    it('debe permitir guardar una cláusula y persistir los cambios', () => {
      component.contratoId = 50;
      component.clausulas.push(
        (component as any).crearClausulaFormGroup(
          {
            _id: 'c-test-50',
            nombre: 'CLÁUSULA DE PRUEBA',
            descripcion: 'Descripción inicial',
            predeterminado: false,
            es_editable: true,
            paragrafos: [],
          },
          '1'
        )
      );

      const clausula0 = component.clausulas.at(0) as any;
      clausula0.get('descripcion')?.setValue('Descripción modificada por el usuario');
      clausula0.get('descripcion')?.markAsDirty();

      component.ejecutarGuardarClausula(0);

      expect(clausula0.get('descripcion')?.dirty).toBe(false);
      const cached = localStorage.getItem('clausulas_contrato_50');
      expect(cached).toBeTruthy();
      expect(cached).toContain('Descripción modificada por el usuario');
    });

    it('debe alertar si se intenta abrir el visor PDF sin contratoGeneral id válido', async () => {
      component.contratoId = 0;
      fixture.componentRef.setInput('contratoGeneral', undefined);
      await component.openPdfViewer();
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('No se ha guardado el contrato general')
      );
    });

    it('debe solicitar la minuta con el id del contrato y abrir el diálogo modal', async () => {
      fixture.componentRef.setInput('contratoGeneral', { id: 2 } as any);
      const minutasMidService = TestBed.inject(MinutasMidService);
      const dialog = TestBed.inject(MatDialog);

      await component.openPdfViewer();

      expect(minutasMidService.getMinutaPdf).toHaveBeenCalledWith(2);
      expect(dialog.open).toHaveBeenCalled();
    });
  });

  describe('Vista previa de la minuta (#405)', () => {
    let clausulasService: Record<string, jest.Mock>;
    let dialog: { open: jest.Mock };

    const error422: ErrorMinuta = {
      status: 422,
      tipo: 'faltan-datos',
      mensaje: 'Faltan datos para generar la minuta: ordenador del gasto.',
      reintentable: true,
      faltantes: ['ordenador'],
    };

    const botonesVistaPrevia = (): HTMLButtonElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll('button.preview-btn, button.dock-btn-preview'));

    beforeEach(() => {
      clausulasService = TestBed.inject(ClausulasParagrafosService) as unknown as Record<string, jest.Mock>;
      dialog = TestBed.inject(MatDialog) as unknown as { open: jest.Mock };
      fixture.componentRef.setInput('contratoGeneral', { id: 2 } as any);
      component.contratoId = 2;
      mockAlertService.showErrorAlert.mockClear();
      dialog.open.mockClear();
    });

    it.each([
      ['Borrador (genera)', environment.ESTADOS_INTERNOS.BORRADOR],
      ['En revisión del jefe (cargada)', environment.ESTADOS_INTERNOS.EN_REVISION_JEFE],
      ['En firma del ordenador (cargada)', environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR],
    ])('al abrir la minuta en %s no se envían `datos` al visor, así que no aparece "Guardar"', async (_caso, estado) => {
      component.estadoInternoActual = estado;

      await component.openPdfViewer();

      const data = dialog.open.mock.calls[0][1].data;
      expect(data).not.toHaveProperty('datos');
      expect(data).toEqual({ file: expect.any(Blob) });
    });

    it('abre el visor solo con el PDF de getMinutaPdf', async () => {
      await component.openPdfViewer();

      expect(mockMinutasMidService.getMinutaPdf).toHaveBeenCalledWith(2);
      expect(dialog.open).toHaveBeenCalledTimes(1);
      const [modal, config] = dialog.open.mock.calls[0];
      expect(modal).toBe(PdfViewerModalComponent);
      expect(Object.keys(config.data)).toEqual(['file']);
      expect(config.data.file).toBeInstanceOf(Blob);
      expect(mockGestionCrud.getDocumentos).not.toHaveBeenCalled();
      expect(mockAlertService.showErrorAlert).not.toHaveBeenCalled();
      expect(component.generandoMinuta).toBe(false);
    });

    it('guarda las cláusulas antes de generar, sin la alerta genérica de error HTTP', async () => {
      await component.openPdfViewer();

      expect(clausulasService['put']).toHaveBeenCalledWith('contratos/2', expect.any(Object), 'todos');
      expect(clausulasService['put'].mock.invocationCallOrder[0]).toBeLessThan(
        mockMinutasMidService.getMinutaPdf.mock.invocationCallOrder[0]
      );
    });

    it('ante un ErrorMinuta muestra su mensaje, no abre el modal y libera los botones', async () => {
      mockMinutasMidService.getMinutaPdf.mockReturnValueOnce(throwError(() => error422));

      await component.openPdfViewer();

      expect(mockAlertService.showErrorAlert).toHaveBeenCalledTimes(1);
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(error422.mensaje);
      expect(dialog.open).not.toHaveBeenCalled();
      expect(component.generandoMinuta).toBe(false);
    });

    it('ante un error que no es de la minuta muestra un texto genérico, nunca el técnico', async () => {
      mockMinutasMidService.getMinutaPdf.mockReturnValueOnce(
        throwError(() => new Error("Failed to execute 'atob' on 'Window'"))
      );

      await component.openPdfViewer();

      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
        'No se pudo generar la minuta. Intente en unos minutos; si el problema continúa, contacte a soporte.'
      );
      expect(dialog.open).not.toHaveBeenCalled();
    });

    it('deshabilita los dos botones con "Generando minuta…" mientras dura la petición', async () => {
      const respuesta = new Subject<string>();
      mockMinutasMidService.getMinutaPdf.mockReturnValueOnce(respuesta);

      const pendiente = component.openPdfViewer();
      await Promise.resolve();
      await Promise.resolve();
      fixture.detectChanges();

      expect(component.generandoMinuta).toBe(true);
      expect(botonesVistaPrevia().length).toBe(2);
      for (const boton of botonesVistaPrevia()) {
        expect(boton.disabled).toBe(true);
        expect(boton.textContent).toContain('Generando minuta…');
      }

      respuesta.next(PDF);
      respuesta.complete();
      await pendiente;
      fixture.detectChanges();

      expect(component.generandoMinuta).toBe(false);
      for (const boton of botonesVistaPrevia()) {
        expect(boton.disabled).toBe(false);
        expect(boton.textContent).not.toContain('Generando minuta…');
      }
    });

    it('no pide otra minuta mientras hay una en curso', async () => {
      const respuesta = new Subject<string>();
      mockMinutasMidService.getMinutaPdf.mockReturnValueOnce(respuesta);

      const primera = component.openPdfViewer();
      await Promise.resolve();
      await Promise.resolve();
      await component.openPdfViewer();
      respuesta.next(PDF);
      respuesta.complete();
      await primera;

      expect(mockMinutasMidService.getMinutaPdf).toHaveBeenCalledTimes(1);
      expect(dialog.open).toHaveBeenCalledTimes(1);
    });

    it('si falla el guardado previo no genera la minuta y deja una sola alerta', async () => {
      clausulasService['put'].mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 400, error: { Success: false, Status: 400 } }))
      );
      clausulasService['post'].mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 409, error: { Success: false, Status: 409 } }))
      );

      await component.openPdfViewer();

      expect(clausulasService['post']).toHaveBeenCalledWith('contratos/2', expect.any(Object), 'todos');
      expect(mockMinutasMidService.getMinutaPdf).not.toHaveBeenCalled();
      expect(dialog.open).not.toHaveBeenCalled();
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledTimes(1);
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(GUARDADO_FALLIDO);
      expect(component.generandoMinuta).toBe(false);
    });

    it('si el POST de respaldo responde sin éxito tampoco genera la minuta', async () => {
      clausulasService['put'].mockReturnValueOnce(of({ Success: false }));
      clausulasService['post'].mockReturnValueOnce(of({ Success: false }));

      await component.openPdfViewer();

      expect(mockMinutasMidService.getMinutaPdf).not.toHaveBeenCalled();
      expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(GUARDADO_FALLIDO);
      expect(component.generandoMinuta).toBe(false);
    });

    it('si el PUT falla pero el POST guarda, genera la minuta', async () => {
      clausulasService['put'].mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 400, error: { Success: false, Status: 400 } }))
      );

      await component.openPdfViewer();

      expect(mockMinutasMidService.getMinutaPdf).toHaveBeenCalledWith(2);
      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(mockAlertService.showErrorAlert).not.toHaveBeenCalled();
    });
    describe('desde En revisión del jefe (18/11 y revisión del PR)', () => {
      const ESTADO_CARGADA = environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR;
      const EN_REVISION_JEFE = environment.ESTADOS_INTERNOS.EN_REVISION_JEFE;
      const textoBotones = () =>
        Array.from(fixture.nativeElement.querySelectorAll('button.preview-btn, button.dock-btn-preview')).map(
          (b: any) => b.querySelector('span').textContent.trim()
        );

      it('en Borrador o Rechazado el botón dice "Vista Previa de Minuta"', () => {
        fixture.detectChanges(); // sincroniza el contrato (consulta el estado simulado) antes de fijarlo
        for (const estado of [environment.ESTADOS_INTERNOS.BORRADOR, environment.ESTADOS_INTERNOS.RECHAZADO]) {
          component.estadoInternoActual = estado;
          fixture.detectChanges();
          expect(textoBotones()).toEqual(['Vista Previa de Minuta', 'Vista Previa Minuta']);
        }
      });

      it('en En revisión del jefe el botón dice "Ver Minuta" y muestra la cargada, sin generar', async () => {
        fixture.detectChanges(); // sincroniza el contrato (consulta el estado simulado) antes de fijarlo
        component.estadoInternoActual = EN_REVISION_JEFE;
        fixture.detectChanges();
        expect(textoBotones()).toEqual(['Ver Minuta', 'Ver Minuta']);

        await component.openPdfViewer();

        expect(mockGestor.getDocumento).toHaveBeenCalledWith('uid-9');
        expect(mockMinutasMidService.getMinutaPdf).not.toHaveBeenCalled();
        expect(Object.keys(dialog.open.mock.calls[0][1].data)).toEqual(['file']);
      });

      it('en En firma del ordenador los dos botones dicen "Ver Minuta"', () => {
        fixture.detectChanges(); // sincroniza el contrato (consulta el estado simulado) antes de fijarlo
        component.estadoInternoActual = ESTADO_CARGADA;
        fixture.detectChanges();
        expect(textoBotones()).toEqual(['Ver Minuta', 'Ver Minuta']);
      });

      it('muestra la minuta cargada en el visor, sin guardado previo ni datos para "Guardar"', async () => {
        component.estadoInternoActual = ESTADO_CARGADA;

        await component.openPdfViewer();

        expect(clausulasService['put']).not.toHaveBeenCalled();
        expect(clausulasService['post']).not.toHaveBeenCalled();
        expect(mockGestor.getDocumento).toHaveBeenCalledWith('uid-9');
        expect(mockMinutasMidService.getMinutaPdf).not.toHaveBeenCalled();
        const config = dialog.open.mock.calls[0][1];
        expect(Object.keys(config.data)).toEqual(['file']);
      });

      it('sin minuta cargada la genera y la muestra en el visor', async () => {
        component.estadoInternoActual = ESTADO_CARGADA;
        mockGestionCrud.getDocumentos.mockReturnValue(of({ Data: [] }));

        await component.openPdfViewer();

        expect(mockMinutasMidService.getMinutaPdf).toHaveBeenCalledWith(2);
        expect(Object.keys(dialog.open.mock.calls[0][1].data)).toEqual(['file']);
      });

      it('espera a conocer el estado interno antes de decidir', async () => {
        const estados = new Subject<unknown>();
        TestBed.inject(ContratoGeneralCrudService).getEstados = jest.fn().mockReturnValue(estados) as any;
        fixture.componentRef.setInput('contratoGeneral', { id: 3 } as any);
        fixture.detectChanges();
        component.contratoId = 3;

        const pendiente = component.openPdfViewer();
        await Promise.resolve();
        await Promise.resolve();
        expect(clausulasService['put']).not.toHaveBeenCalled();
        expect(mockGestionCrud.getDocumentos).not.toHaveBeenCalled();
        expect(mockMinutasMidService.getMinutaPdf).not.toHaveBeenCalled();

        estados.next({ Data: [{ id: 5, estado_interno_parametro_id: ESTADO_CARGADA }] });
        estados.complete();
        await pendiente;

        expect(clausulasService['put']).not.toHaveBeenCalled();
        expect(mockGestionCrud.getDocumentos).toHaveBeenCalledTimes(1);
        expect(dialog.open).toHaveBeenCalledTimes(1);
      });
    });

    describe('Estabilización de carga y reactividad (#426)', () => {
      it('en registro nuevo no consulta GET contratos/:id mientras está inactivo, consulta primero las plantillas filtradas y usa tipo-contrato sin filtro solo como respaldo', () => {
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        const getSpy = (clausulasService.get as jest.Mock).mockImplementation((url: string) => {
          if (url === 'plantilla-tipo-contratos/tipo-contrato/6540') {
            return of({
              Success: true,
              Data: [
                {
                  _id: 'tpl-obj',
                  nombre: 'OBJETO CONTRACTUAL',
                  descripcion: 'El objeto es: {{objeto}}',
                  predeterminado: true,
                  es_editable: false,
                  paragrafos: [],
                },
              ],
            });
          }
          return throwError(() => ({ status: 404 }));
        });
        getSpy.mockClear();

        fixture.componentRef.setInput('activo', false);
        fixture.componentRef.setInput('esRegistroNuevo', true);
        fixture.componentRef.setInput('contratoGeneral', {
          id: 88,
          tipo_contrato_id: 6540,
          unidad_ejecutora_id: 6818,
        });
        fixture.detectChanges();

        expect(getSpy).not.toHaveBeenCalled();

        fixture.componentRef.setInput('activo', true);
        fixture.detectChanges();

        const llamadas = getSpy.mock.calls.map(([u]) => u);
        expect(llamadas).not.toContain('contratos/88');
        expect(llamadas[0]).toContain('query=reversion_saldo:');
        expect(llamadas[0]).toContain('unidad_ejecutora_id:6818');
        const idxSinFiltro = llamadas.indexOf('plantilla-tipo-contratos/tipo-contrato/6540');
        expect(idxSinFiltro).toBeGreaterThan(0);
        expect(component.clausulas.length).toBe(1);
      });

      it('si la plantilla filtrada responde cláusulas, no cae a la consulta sin filtros', () => {
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        const urlFiltrada =
          'plantilla-tipo-contratos/tipo-contrato/6540?query=reversion_saldo:false;aplica_poliza:true;unidad_ejecutora_id:6818';
        const getSpy = (clausulasService.get as jest.Mock).mockImplementation((url: string) => {
          if (url === urlFiltrada) {
            return of({
              Success: true,
              Data: [
                {
                  _id: 'tpl-filtrada',
                  nombre: 'CLÁUSULA ESPECÍFICA',
                  descripcion: 'Texto filtrado',
                  predeterminado: true,
                  es_editable: false,
                  paragrafos: [],
                },
              ],
            });
          }
          return throwError(() => ({ status: 404 }));
        });
        getSpy.mockClear();

        fixture.componentRef.setInput('activo', true);
        fixture.componentRef.setInput('esRegistroNuevo', true);
        fixture.componentRef.setInput('contratoGeneral', {
          id: 89,
          tipo_contrato_id: 6540,
          unidad_ejecutora_id: 6818,
          aplica_poliza: true,
          clausula_registro_presupuestal: false,
        });
        fixture.detectChanges();

        expect(getSpy).toHaveBeenCalledTimes(1);
        expect(getSpy).toHaveBeenCalledWith(urlFiltrada);
        expect(component.clausulas.at(0).get('nombre')?.value).toBe('CLÁUSULA ESPECÍFICA');
      });

      it('al actualizar contratoGeneral con objeto y actividades tras cargar cláusulas, renderiza inmediatamente los valores nuevos', () => {
        fixture.componentRef.setInput('esRegistroNuevo', true);
        fixture.componentRef.setInput('contratoGeneral', {
          id: 90,
          tipo_contrato_id: 6540,
          unidad_ejecutora_id: 6818,
        });
        fixture.detectChanges();

        const plantilla = 'Objeto: {{objeto}}. Actividades: {{actividades}}';
        let htmlSinDatos = (component.renderizarDescripcionClausula(plantilla) as any).changingThisBreaksApplicationSecurity;
        expect(htmlSinDatos).toContain('Objeto del contrato pendiente de definir');
        expect(htmlSinDatos).toContain('Actividades específicas pendientes de registrar');

        fixture.componentRef.setInput('contratoGeneral', {
          id: 90,
          tipo_contrato_id: 6540,
          unidad_ejecutora_id: 6818,
          objeto: 'Prestar servicios de arquitectura',
          actividades: '01. Diseñar módulos',
        });
        fixture.detectChanges();

        const htmlActualizado = (component.renderizarDescripcionClausula(plantilla) as any).changingThisBreaksApplicationSecurity;
        expect(htmlActualizado).toContain('Prestar servicios de arquitectura');
        expect(htmlActualizado).toContain('01. Diseñar módulos');
        expect(htmlActualizado).not.toContain('pendiente de definir');
        expect(htmlActualizado).not.toContain('pendientes de registrar');
      });

      it('interpola variables de minuta sin dejar placeholders {{...}} con un contrato guardado tras simplificar selectores (#436)', () => {
        const cdpsService = TestBed.inject(CdpsService);
        jest.spyOn(cdpsService, 'getLocalCDP').mockReturnValue([
          {
            numero_disponibilidad: '28',
            vigencia: '2026',
            descripcion: 'Rubro TIC',
            valor_contratacion: '12000000',
            valor_a_tomar: '12000000',
          } as any,
        ]);

        fixture.componentRef.setInput('esRegistroNuevo', true);
        fixture.componentRef.setInput('contratoGeneral', {
          id: 91,
          tipo_contrato_id: 6546,
          unidad_ejecutora_id: 6818,
          procedimiento_id: 66,
          clausula_registro_presupuestal: true,
          valor_pesos: 12000000,
          plazo_ejecucion: 6,
          unidad_ejecucion_id: 1,
          objeto: 'Prestar servicios de soporte',
          actividades: '01. Atender requerimientos técnicos.',
        });
        fixture.detectChanges();
        component.unidadPlazoNombre = 'MESES';

        const plantilla =
          'Objeto: {{objeto}}. Actividades: {{actividades}}. Valor: {{valorTexto}} ($ {{valorPesos}}). CDP {{numero_cdp_id}} vigencia {{vigencia_cdp}} rubro {{rubro_cdp}}. Plazo: {{plazo}}.';
        const html = (component.renderizarDescripcionClausula(plantilla) as any).changingThisBreaksApplicationSecurity;

        expect(html).not.toMatch(/\{\{[^}]+\}\}/);
        expect(html).toContain('Prestar servicios de soporte');
        expect(html).toContain('01. Atender requerimientos técnicos.');
        expect(html).toContain('12.000.000');
        expect(html).toContain('28');
        expect(html).toContain('2026');
        expect(html).toContain('Rubro TIC');
        expect(html).toContain('6 MESES');
      });
    });

    describe('Flujo final de Guardar y Continuar en Cláusulas (Terminar edición / Seguir editando)', () => {
      beforeEach(() => {
        fixture.componentRef.setInput('activo', true);
        fixture.componentRef.setInput('esRegistroNuevo', true);
        fixture.componentRef.setInput('contratoGeneral', {
          id: 95,
          tipo_contrato_id: 6546,
          unidad_ejecutora_id: 6818,
        });
        const dialog = TestBed.inject(MatDialog);
        (dialog.open as jest.Mock).mockReturnValue({ afterClosed: () => of({ confirmado: true }) });
        fixture.detectChanges();
      });

      it('si el usuario elige "Terminar edición" tras guardar exitosamente, emite finalizarEdicion', async () => {
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        (clausulasService.put as jest.Mock).mockReturnValue(of({ Success: true, Data: { ok: true } }));
        mockAlertService.showSuccessChoiceAlert.mockResolvedValue({ isConfirmed: true });

        const finalizarSpy = jest.fn();
        component.finalizarEdicion.subscribe(finalizarSpy);

        await component.guardarYContinuar();
        await new Promise((r) => setTimeout(r));

        expect(mockAlertService.showSuccessChoiceAlert).toHaveBeenCalledWith(
          expect.stringContaining('¿Desea terminar la edición'),
          'Clausulado guardado exitosamente',
          'Terminar edición',
          'Seguir editando'
        );
        expect(finalizarSpy).toHaveBeenCalledTimes(1);
      });

      it('si el usuario cancela el modal de vigencia en cláusulas, no guarda ni emite finalizarEdicion (#456)', async () => {
        const dialog = TestBed.inject(MatDialog);
        (dialog.open as jest.Mock).mockReturnValue({ afterClosed: () => of({ confirmado: false }) });
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        const putSpy = clausulasService.put as jest.Mock;
        putSpy.mockClear();

        const finalizarSpy = jest.fn();
        component.finalizarEdicion.subscribe(finalizarSpy);

        await component.guardarYContinuar();

        expect(putSpy).not.toHaveBeenCalled();
        expect(finalizarSpy).not.toHaveBeenCalled();
      });

      it('si el usuario elige "Seguir editando", permanece en el formulario sin emitir finalizarEdicion', async () => {
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        (clausulasService.put as jest.Mock).mockReturnValue(of({ Success: true, Data: { ok: true } }));
        mockAlertService.showSuccessChoiceAlert.mockResolvedValue({ isConfirmed: false, isDismissed: true });

        const finalizarSpy = jest.fn();
        component.finalizarEdicion.subscribe(finalizarSpy);

        await component.guardarYContinuar();
        await new Promise((r) => setTimeout(r));

        expect(mockAlertService.showSuccessChoiceAlert).toHaveBeenCalledTimes(1);
        expect(finalizarSpy).not.toHaveBeenCalled();
      });

      it('si falla el guardado en el servidor (PUT y POST fallan), muestra error, emite stepCompleted(false) y no pregunta por terminar edición', async () => {
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        (clausulasService.put as jest.Mock).mockReturnValue(throwError(() => ({ status: 500 })));
        (clausulasService.post as jest.Mock).mockReturnValue(throwError(() => ({ status: 500 })));

        const finalizarSpy = jest.fn();
        const completados: boolean[] = [];
        component.finalizarEdicion.subscribe(finalizarSpy);
        component.stepCompleted.subscribe((estado) => completados.push(estado));

        await component.guardarYContinuar();
        await new Promise((r) => setTimeout(r));

        expect(mockAlertService.showSuccessChoiceAlert).not.toHaveBeenCalled();
        expect(mockAlertService.showErrorAlert).toHaveBeenCalledWith(
          expect.stringContaining('No fue posible guardar el clausulado')
        );
        expect(finalizarSpy).not.toHaveBeenCalled();
        expect(completados).toContain(false);
        expect(completados).not.toContain(true);
      });

      it('si POST responde sin éxito tras fallar PUT, emite stepCompleted(false) y no true', async () => {
        const clausulasService = TestBed.inject(ClausulasParagrafosService);
        (clausulasService.put as jest.Mock).mockReturnValue(throwError(() => ({ status: 500 })));
        (clausulasService.post as jest.Mock).mockReturnValue(of({ Success: false, Data: null }));

        const completados: boolean[] = [];
        component.stepCompleted.subscribe((estado) => completados.push(estado));

        await component.guardarYContinuar();
        await new Promise((r) => setTimeout(r));

        expect(completados).toEqual([false]);
      });
    });

    describe('Renderizado de amparos, plazo y vista previa en cláusulas editables', () => {
      const plantillaAmparos =
        'Garantía única que ampare:[% if amparos %][% for amparo in amparos %][% endfor %]<table><tr><td>AMPAROSUFICIENCIADESCRIPCIÓN</td></tr><tr><td>{{ amparo.nombre }}</td><td>{{ amparo.suficiencia }}</td><td>{{ amparo.descripcion }}</td></tr></table>{% endif %}';

      it('conserva intactos valores monetarios como $1.500.000 en la descripción de amparos y especificaciones', () => {
        component.amparosCatalogo = [{ Id: 6604, Nombre: 'Amparo de Cumplimiento' }];
        component.amparosList = [
          {
            id: 1,
            contrato_general_id: 95,
            poliza_id: null,
            amparo_id: 6604,
            tipo_valor_amparo_id: 2,
            suficiencia: 10,
            valor: null,
            descripcion: 'Cubrimiento mínimo de $1.500.000 y recargo $$ extra',
            fecha_inicio: null,
            fecha_fin: null,
            activo: true,
          },
        ];
        component.especificacionesList = [
          {
            id: 1,
            descripcion: 'Equipo de $1.500.000',
            cantidad: 1,
            valor_unitario: 1500000,
            valor_total: 1500000,
          },
        ];

        const htmlAmparos = (component.renderizarDescripcionClausula(plantillaAmparos) as any)
          .changingThisBreaksApplicationSecurity;
        expect(htmlAmparos).toContain('$1.500.000');
        expect(htmlAmparos).toContain('$$ extra');

        const htmlEsp = (
          component.renderizarDescripcionClausula('{% if especificaciones %}x{% endif %}') as any
        ).changingThisBreaksApplicationSecurity;
        expect(htmlEsp).toContain('Equipo de $1.500.000');
      });

      it('renderiza el bloque de amparos como tabla con nombre del catálogo, suficiencia y descripción', () => {
        component.amparosCatalogo = [
          { Id: 6604, Nombre: 'Amparo de Calidad del Bien o Servicio' },
          { Id: environment.AMPARO_CREC_ID, Nombre: 'Amparo CREC' },
        ];
        component.amparosList = [
          {
            id: 1,
            contrato_general_id: 95,
            poliza_id: null,
            amparo_id: 6604,
            tipo_valor_amparo_id: 2,
            suficiencia: 10,
            valor: null,
            descripcion: 'p1',
            fecha_inicio: null,
            fecha_fin: null,
            activo: true,
          },
          {
            id: 2,
            contrato_general_id: 95,
            poliza_id: null,
            amparo_id: environment.AMPARO_CREC_ID,
            tipo_valor_amparo_id: 1,
            suficiencia: 5,
            valor: null,
            descripcion: 'Riesgo CREC',
            fecha_inicio: null,
            fecha_fin: null,
            activo: true,
          },
        ];

        const html = (component.renderizarDescripcionClausula(plantillaAmparos) as any)
          .changingThisBreaksApplicationSecurity;

        expect(html).not.toMatch(/\{\{[^}]+\}\}/);
        expect(html).not.toMatch(/\[%|%\]|\{%|%\}/);
        expect(html).toContain('Amparo de Calidad del Bien o Servicio');
        expect(html).toContain('10%');
        expect(html).toContain('p1');
        expect(html).toContain('Amparo CREC');
        expect(html).toContain('5 SMLMV');
        expect(html).toContain('Riesgo CREC');
        expect(html).toContain('amparos-minuta-render');
      });

      it('muestra placeholder cuando la cláusula tiene bloque de amparos pero el contrato no tiene amparos registrados', () => {
        component.amparosList = [];
        const html = (component.renderizarDescripcionClausula(plantillaAmparos) as any)
          .changingThisBreaksApplicationSecurity;

        expect(html).toContain('Amparos y garantías pendientes de registrar');
        expect(html).not.toMatch(/\{\{[^}]+\}\}/);
      });

      it('renderiza {{plazo_ejecucion}}, {{modo_pago}}, {{justificacion}} y {{fecha_suscripcion_estudios}}', () => {
        fixture.componentRef.setInput('contratoGeneral', {
          id: 96,
          tipo_contrato_id: 6546,
          unidad_ejecutora_id: 6818,
          plazo_ejecucion: 4,
          unidad_ejecucion_id: 1,
          modo_pago: 'Mensualidades vencidas',
          justificacion: 'Necesidad técnica verificada',
          fecha_suscripcion_estudio: '2026-03-10T00:00:00Z' as any,
        });
        fixture.detectChanges();
        component.unidadPlazoNombre = 'MESES';

        const texto =
          'Plazo: {{plazo_ejecucion}}. Pago: {{modo_pago}}. Justificación: {{justificacion}}. Fecha: {{fecha_suscripcion_estudios}}.';
        const html = (component.renderizarDescripcionClausula(texto) as any)
          .changingThisBreaksApplicationSecurity;

        expect(html).not.toMatch(/\{\{[^}]+\}\}/);
        expect(html).toContain('4 MESES');
        expect(html).toContain('Mensualidades vencidas');
        expect(html).toContain('Necesidad técnica verificada');
        expect(html).toContain('2026-03-10');
      });

      it('detecta variables Jinja2 con tieneVariablesPlantilla y muestra vista previa en cláusula editable sin alterar el valor del editor', () => {
        expect(component.tieneVariablesPlantilla('Texto plano')).toBe(false);
        expect(component.tieneVariablesPlantilla('Plazo {{plazo_ejecucion}}')).toBe(true);
        expect(component.tieneVariablesPlantilla(plantillaAmparos)).toBe(true);

        fixture.componentRef.setInput('contratoGeneral', {
          id: 97,
          tipo_contrato_id: 6546,
          unidad_ejecutora_id: 6818,
          plazo_ejecucion: 6,
          unidad_ejecucion_id: 1,
        });
        fixture.detectChanges();
        component.unidadPlazoNombre = 'MESES';

        component.clausulas.clear();
        component.clausulas.push(
          (component as any).crearClausulaFormGroup(
            {
              _id: 'c-plazo',
              nombre: 'Plazo.',
              descripcion: 'El plazo de ejecución del Contrato es {{plazo_ejecucion}}.',
              predeterminado: false,
              es_editable: true,
              paragrafos: [],
            },
            '6'
          )
        );
        component.clausulaSeleccionadaIndex = 0;
        fixture.detectChanges();

        const preview = fixture.nativeElement.querySelector('.clausula-preview-box');
        expect(preview).toBeTruthy();
        expect(preview.textContent).toContain('6 MESES');
        expect(component.clausulas.at(0).get('descripcion')?.value).toBe(
          'El plazo de ejecución del Contrato es {{plazo_ejecucion}}.'
        );
      });
    });
  });
});
