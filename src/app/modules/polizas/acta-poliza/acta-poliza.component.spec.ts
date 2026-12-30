import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ActaPolizaComponent } from './acta-poliza.component';
import * as archivoPdf from './archivo-pdf';
import { EstadosPolizaService } from 'src/app/services/estados-poliza.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { UserService } from 'src/app/services/user.service';
import { AlertService } from 'src/app/services/alert.service';
import {
  AccionPoliza,
  ConsultaEstadosPoliza,
} from 'src/app/types/estados-poliza.models';
import {
  commonPolizasTestImports,
  commonPolizasTestSchemas,
} from 'src/app/testing/angular-testbed.helpers';

const PDF = 'JVBERi0xLjQK';

const accion = (parcial: Partial<AccionPoliza>): AccionPoliza => ({
  evento: 'registrar-acta',
  actividad: 'Registrar acta',
  actor: 'abogado',
  rol: 'ABOGADO_CONTRATACION_RECTOR',
  destino: 'ACTA_REGISTRADA',
  requiere_motivo: false,
  requiere_documento: true,
  ...parcial,
});

const REGISTRAR = accion({});
const ENVIAR = accion({
  evento: 'enviar-a-jefe',
  destino: 'EN_REVISION_JEFE',
  requiere_documento: false,
});
const REENVIAR = accion({
  evento: 'enviar-a-jefe',
  actividad: 'Cargar acta corregida y enviar al jefe',
  destino: 'EN_REVISION_JEFE',
  requiere_documento: true,
});
const APROBAR_JEFE = accion({
  evento: 'aprobar',
  actor: 'jefe',
  rol: 'JEFE_CONTRATACION_RECTOR',
  destino: 'ACTA_APROBADA_JEFE',
  siguiente: 'EN_REVISION_SUPERVISOR',
});
const RECHAZAR_JEFE = accion({
  evento: 'rechazar',
  actor: 'jefe',
  rol: 'JEFE_CONTRATACION_RECTOR',
  destino: 'RECHAZADA',
  requiere_motivo: true,
  requiere_documento: false,
});

function consulta(
  codigo: any,
  acciones: AccionPoliza[],
  extra: Partial<ConsultaEstadosPoliza> = {}
): ConsultaEstadosPoliza {
  return {
    poliza_id: 9,
    contrato_general_id: 5,
    unidad_ejecutora_id: 6818,
    flujo: true,
    estado: codigo
      ? {
          id: 1,
          estado_parametro_id: 1,
          codigo,
          motivo: null,
          usuario_id: 7,
          usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
          fecha_creacion: '2026-12-21T10:00:00Z',
          inferido: false,
        }
      : null,
    historial: [],
    acta: null,
    acciones,
    ...extra,
  };
}

function archivo(nombre = 'acta.pdf', contenido = '%PDF-1.4', tipo = 'application/pdf'): File {
  return new File([contenido], nombre, { type: tipo });
}

describe('ActaPolizaComponent', () => {
  let component: ActaPolizaComponent;
  let fixture: ComponentFixture<ActaPolizaComponent>;
  let estados: { consultar: jest.Mock; registrarEvento: jest.Mock };
  let polizas: {
    subirActaFirmada: jest.Mock;
    getActaAprobacionPoliza: jest.Mock;
    getDocumentoGestor: jest.Mock;
  };
  let userService: { getPersonaId: jest.Mock };
  let alertas: {
    showConfirmAlert: jest.Mock;
    showSuccessAlert: jest.Mock;
    showErrorAlert: jest.Mock;
    showAlert: jest.Mock;
  };

  beforeEach(async () => {
    estados = {
      consultar: jest.fn().mockReturnValue(of({ Data: consulta('POR_REGISTRAR_ACTA', [REGISTRAR]) })),
      registrarEvento: jest
        .fn()
        .mockReturnValue(of({ Data: { estado: { codigo: 'ACTA_REGISTRADA' } } })),
    };
    polizas = {
      subirActaFirmada: jest
        .fn()
        .mockReturnValue(of({ Status: '200', res: { Id: 501, Enlace: 'enlace-501' } })),
      getActaAprobacionPoliza: jest.fn().mockReturnValue(of({ Success: true, Data: PDF })),
      getDocumentoGestor: jest.fn().mockReturnValue(of({ file: PDF })),
    };
    userService = { getPersonaId: jest.fn().mockResolvedValue(7) };
    alertas = {
      showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
      showSuccessAlert: jest.fn().mockResolvedValue({}),
      showErrorAlert: jest.fn(),
      showAlert: jest.fn(),
    };
    jest.spyOn(archivoPdf, 'leerPdfBase64').mockResolvedValue(PDF);

    await TestBed.configureTestingModule({
      declarations: [ActaPolizaComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        { provide: EstadosPolizaService, useValue: estados },
        { provide: PolizasService, useValue: polizas },
        { provide: UserService, useValue: userService },
        { provide: AlertService, useValue: alertas },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ActaPolizaComponent);
    component = fixture.componentInstance;
    component.polizaId = 9;
    component.contratoId = '5';
  });

  afterEach(() => jest.restoreAllMocks());

  async function cargar() {
    await component.cargar();
    fixture.detectChanges();
  }

  const botones = (): string[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.acciones button')
    ).map((b) => (b.textContent ?? '').trim());

  it('muestra el estado con nombre legible y solo los botones que llegan en acciones', async () => {
    await cargar();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Por registrar acta');
    expect(botones()).toEqual(['Cargar acta firmada']);
  });

  it('sin acciones (otro rol o estado final) no muestra botones', async () => {
    estados.consultar.mockReturnValue(of({ Data: consulta('EN_REVISION_JEFE', []) }));
    await cargar();

    expect(botones()).toEqual([]);
  });

  it('muestra historial (fecha, rol, motivo), acta vigente y el aviso del MID', async () => {
    estados.consultar.mockReturnValue(
      of({
        Data: consulta('RECHAZADA', [], {
          aviso: 'No se pudo verificar si es el supervisor principal',
          acta: {
            id: 3,
            documento_id: 501,
            documento_enlace: 'enlace-501',
            usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
            fecha_creacion: '2026-12-21T10:00:00Z',
          },
          historial: [
            {
              id: 1,
              estado_parametro_id: 1,
              codigo: 'ACTA_REGISTRADA',
              motivo: null,
              usuario_id: 7,
              usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
              fecha_creacion: '2026-12-20T10:00:00Z',
              inferido: false,
            },
            {
              id: 2,
              estado_parametro_id: 2,
              codigo: 'RECHAZADA',
              motivo: 'Falta la firma',
              usuario_id: 8,
              usuario_rol: 'JEFE_CONTRATACION_RECTOR',
              fecha_creacion: '2026-12-21T10:00:00Z',
              inferido: false,
            },
          ],
        }),
      })
    );
    await cargar();
    const el = fixture.nativeElement as HTMLElement;
    const filas = Array.from(el.querySelectorAll('.historial tbody tr')).map((tr) =>
      (tr.textContent ?? '').replace(/\s+/g, ' ').trim()
    );

    expect(filas[0]).toContain('Rechazada');
    expect(filas[0]).toContain('21/12/2026 10:00');
    expect(filas[0]).toContain('Jefe de contratación (Rectoría)');
    expect(filas[0]).toContain('Falta la firma');
    expect(filas[1]).toContain('Acta registrada');
    expect(filas[1]).toContain('20/12/2026 10:00');
    expect(el.textContent).toContain('cargada el 21/12/2026 10:00');
    expect(el.textContent).toContain('Ver acta');
    expect(el.textContent).toContain('No se pudo verificar si es el supervisor principal');
  });

  it('error de consulta se muestra y permite reintentar', async () => {
    estados.consultar.mockReturnValue(throwError(() => ({ status: 502, error: { Message: 'CRUD caído' } })));
    await cargar();

    expect(component.errorConsulta).toContain('CRUD caído');
    expect(component.consultaCargada).toBeTruthy();
  });

  describe('cargar el acta firmada', () => {
    beforeEach(async () => {
      await cargar();
      await component.elegir(REGISTRAR);
    });

    it('sube el PDF al gestor y luego llama registrar-acta con la referencia', async () => {
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(polizas.subirActaFirmada).toHaveBeenCalledWith(5, 9, PDF, 'abogado');
      expect(estados.registrarEvento).toHaveBeenCalledWith(9, {
        evento: 'registrar-acta',
        usuario_id: 7,
        usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
        documento: { documento_id: 501, documento_enlace: 'enlace-501' },
      });
      expect(estados.consultar).toHaveBeenCalledTimes(2);
      expect(component.accionAbierta).toBeNull();
    });

    it('rechaza archivos que no son PDF o están vacíos, sin subir nada', async () => {
      const entrada = (f: File) => ({ target: { files: [f], value: 'x' } }) as any;
      component.seleccionarArchivo(entrada(archivo('acta.docx', 'x', 'application/msword')));
      expect(component.errorArchivo).toBe('El acta debe ser un archivo PDF.');
      expect(component.archivo).toBeNull();

      component.seleccionarArchivo(entrada(archivo('acta.pdf', '')));
      expect(component.errorArchivo).toBe('El archivo está vacío.');

      await component.enviarFormulario();
      expect(polizas.subirActaFirmada).not.toHaveBeenCalled();
      expect(estados.registrarEvento).not.toHaveBeenCalled();
    });

    it('un archivo con extensión .pdf que no es PDF se rechaza al leerlo', async () => {
      (archivoPdf.leerPdfBase64 as jest.Mock).mockRejectedValue(
        new Error('El archivo no es un PDF válido.')
      );
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(component.errorArchivo).toBe('El archivo no es un PDF válido.');
      expect(polizas.subirActaFirmada).not.toHaveBeenCalled();
      expect(estados.registrarEvento).not.toHaveBeenCalled();
    });

    it('si falla el gestor documental no llama al MID', async () => {
      polizas.subirActaFirmada.mockReturnValue(throwError(() => new Error('nuxeo caído')));
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(estados.registrarEvento).not.toHaveBeenCalled();
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('gestor documental'),
        'Error',
        undefined
      );

      polizas.subirActaFirmada.mockReturnValue(of({ Status: '500' }));
      await component.enviarFormulario();
      expect(estados.registrarEvento).not.toHaveBeenCalled();
    });

    it('si falla el MID, el reintento usa el documento ya subido sin subirlo otra vez', async () => {
      estados.registrarEvento.mockReturnValueOnce(
        throwError(() => ({ status: 502, details: { Message: 'CRUD caído', Data: null } }))
      );
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(alertas.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('no se vuelve a subir'),
        'Error',
        undefined
      );
      expect(component.accionAbierta).toBe(REGISTRAR);

      await component.enviarFormulario();

      expect(polizas.subirActaFirmada).toHaveBeenCalledTimes(1);
      expect(estados.registrarEvento).toHaveBeenCalledTimes(2);
      expect(estados.registrarEvento.mock.calls[1][1].documento).toEqual({
        documento_id: 501,
        documento_enlace: 'enlace-501',
      });
    });

    it('si cambia el archivo después del fallo, sube el nuevo', async () => {
      estados.registrarEvento.mockReturnValueOnce(throwError(() => ({ status: 502, details: {} })));
      component.archivo = archivo();
      await component.enviarFormulario();

      component.archivo = archivo('otra.pdf', '%PDF-1.5 distinto');
      await component.enviarFormulario();

      expect(polizas.subirActaFirmada).toHaveBeenCalledTimes(2);
    });

    it('sin usuario en la sesión muestra error y no sube ni llama al MID', async () => {
      userService.getPersonaId.mockRejectedValue(new Error('sin persona_id'));
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(alertas.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('usuario de la sesión'),
        'Error',
        undefined
      );
      expect(polizas.subirActaFirmada).not.toHaveBeenCalled();
      expect(estados.registrarEvento).not.toHaveBeenCalled();
    });

    it('descarga el acta generada con los datos registrados para firmarla', async () => {
      const descargar = jest.spyOn(archivoPdf, 'descargarPdf').mockImplementation(() => undefined);
      await component.descargarParaFirmar(REGISTRAR);

      expect(polizas.getActaAprobacionPoliza).toHaveBeenCalledWith(5, 9);
      expect(descargar).toHaveBeenCalledWith(PDF, 'acta-aprobacion-poliza-9.pdf');
    });

    it('muestra el número de la póliza junto a la descarga y al cargar el PDF', () => {
      component.numeroPoliza = 'POL-B-222';
      fixture.detectChanges();
      const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(texto).toContain('de la póliza N.º POL-B-222');
      expect(texto).toContain('Cargue el PDF firmado de la póliza N.º POL-B-222');
    });

    it('sin número muestra el id de la póliza', () => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'de la póliza (id 9)'
      );
    });

    it('la confirmación antes de cargar el acta firmada dice el número de la póliza', async () => {
      component.numeroPoliza = 'POL-B-222';
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(alertas.showConfirmAlert).toHaveBeenCalledWith(
        expect.stringContaining('como acta firmada de la póliza N.º POL-B-222'),
        expect.any(String),
        undefined
      );
    });

    it.each([
      [
        'en el cuerpo (Status 404)',
        () => of({ Success: false, Status: 404, Message: 'Póliza 9 no encontrada' }),
        'Póliza 9 no encontrada.',
      ],
      [
        'como HTTP 400',
        () =>
          throwError(() => ({
            status: 400,
            error: { Success: false, Status: 400, Message: 'El parámetro poliza_id debe ser un entero positivo' },
          })),
        'El parámetro poliza_id debe ser un entero positivo.',
      ],
    ])('si la minuta responde error %s no descarga nada y lo explica', async (_caso, respuesta, motivo) => {
      const descargar = jest.spyOn(archivoPdf, 'descargarPdf').mockImplementation(() => undefined);
      polizas.getActaAprobacionPoliza.mockReturnValue(respuesta());
      component.numeroPoliza = 'POL-B-222';

      await component.descargarParaFirmar(REGISTRAR);

      expect(descargar).not.toHaveBeenCalled();
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(
        `No se descargó el acta de la póliza N.º POL-B-222: ${motivo}`,
        'Error',
        undefined
      );
      expect(component.consultandoActa).toBe(false);
    });
  });

  describe('acciones del jefe', () => {
    beforeEach(async () => {
      estados.consultar.mockReturnValue(
        of({
          Data: consulta('EN_REVISION_JEFE', [APROBAR_JEFE, RECHAZAR_JEFE], {
            acta: { id: 3, documento_id: 501, documento_enlace: 'enlace-501' },
          }),
        })
      );
      await cargar();
    });

    it('aprobar con el PDF de las dos firmas usa el rol del jefe que indica el MID', async () => {
      expect(botones()).toEqual(['Aprobar y cargar acta firmada', 'Rechazar']);
      await component.elegir(APROBAR_JEFE);
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(polizas.subirActaFirmada).toHaveBeenCalledWith(5, 9, PDF, 'abogado y jefe');
      expect(estados.registrarEvento).toHaveBeenCalledWith(
        9,
        expect.objectContaining({ evento: 'aprobar', usuario_rol: 'JEFE_CONTRATACION_RECTOR' })
      );
    });

    it('el jefe descarga el acta vigente para agregar su firma', async () => {
      const descargar = jest.spyOn(archivoPdf, 'descargarPdf').mockImplementation(() => undefined);
      await component.descargarParaFirmar(APROBAR_JEFE);

      expect(polizas.getDocumentoGestor).toHaveBeenCalledWith('enlace-501');
      expect(descargar).toHaveBeenCalled();
    });

    it('rechazar exige motivo, de máximo 250 caracteres', async () => {
      await component.elegir(RECHAZAR_JEFE);

      component.motivo.setValue('   ');
      await component.enviarFormulario();
      expect(estados.registrarEvento).not.toHaveBeenCalled();

      component.motivo.setValue('x'.repeat(251));
      await component.enviarFormulario();
      expect(estados.registrarEvento).not.toHaveBeenCalled();

      component.motivo.setValue('  Falta la firma del contratista  ');
      await component.enviarFormulario();
      expect(estados.registrarEvento).toHaveBeenCalledWith(9, {
        evento: 'rechazar',
        usuario_id: 7,
        usuario_rol: 'JEFE_CONTRATACION_RECTOR',
        motivo: 'Falta la firma del contratista',
      });
    });

    it('502 con pendiente EN_REVISION_SUPERVISOR ofrece reintentar la aprobación', async () => {
      estados.registrarEvento.mockReturnValueOnce(
        throwError(() => ({
          status: 502,
          details: { Message: 'No se pudo pasar a revisión', Data: { pendiente: 'EN_REVISION_SUPERVISOR' } },
        }))
      );
      const reintentar = accion({
        evento: 'aprobar',
        actor: 'jefe',
        rol: 'JEFE_CONTRATACION_RECTOR',
        destino: 'EN_REVISION_SUPERVISOR',
        requiere_documento: false,
      });
      estados.consultar.mockReturnValue(of({ Data: consulta('ACTA_APROBADA_JEFE', [reintentar]) }));

      await component.elegir(APROBAR_JEFE);
      component.archivo = archivo();
      await component.enviarFormulario();
      fixture.detectChanges();

      expect(alertas.showAlert).toHaveBeenCalledWith(
        expect.stringContaining('Reintentar aprobación'),
        'Aprobación incompleta',
        undefined
      );
      expect(botones()).toEqual(['Reintentar aprobación']);

      await component.elegir(reintentar);
      expect(estados.registrarEvento).toHaveBeenLastCalledWith(9, {
        evento: 'aprobar',
        usuario_id: 7,
        usuario_rol: 'JEFE_CONTRATACION_RECTOR',
      });
    });

    it('ante un 409 avisa y vuelve a consultar el estado', async () => {
      estados.registrarEvento.mockReturnValueOnce(
        throwError(() => ({ status: 409, details: { Message: 'La póliza está en RECHAZADA' } }))
      );
      const llamadas = estados.consultar.mock.calls.length;
      await component.elegir(RECHAZAR_JEFE);
      component.motivo.setValue('motivo');
      await component.enviarFormulario();

      expect(alertas.showAlert).toHaveBeenCalledWith(
        expect.stringContaining('La póliza está en RECHAZADA'),
        'La póliza cambió',
        undefined
      );
      expect(estados.consultar.mock.calls.length).toBe(llamadas + 1);
    });

    it('no repite el punto cuando el mensaje del MID ya termina en punto', async () => {
      estados.registrarEvento
        .mockReturnValueOnce(
          throwError(() => ({ status: 409, details: { Message: 'La póliza está en RECHAZADA.' } }))
        )
        .mockReturnValueOnce(
          throwError(() => ({ status: 500, details: { Message: 'Error interno del servidor.' } }))
        );
      await component.elegir(RECHAZAR_JEFE);
      component.motivo.setValue('motivo');
      await component.enviarFormulario();
      await component.elegir(RECHAZAR_JEFE);
      component.motivo.setValue('motivo');
      await component.enviarFormulario();

      const textos = [
        ...alertas.showAlert.mock.calls.map((c) => c[0]),
        ...alertas.showErrorAlert.mock.calls.map((c) => c[0]),
      ];
      expect(textos).toEqual([
        'La póliza está en RECHAZADA. Se actualizó el estado de la póliza.',
        'Error interno del servidor.',
      ]);
    });
  });

  describe('RECHAZADA: acta corregida y envío al jefe', () => {
    const texto = () =>
      (fixture.nativeElement as HTMLElement).textContent ?? '';

    beforeEach(async () => {
      estados.consultar.mockReturnValue(
        of({
          Data: consulta('RECHAZADA', [REENVIAR], {
            estado: {
              id: 4,
              estado_parametro_id: 7,
              codigo: 'RECHAZADA',
              motivo: 'Falta un amparo',
              usuario_id: 8,
              usuario_rol: 'JEFE_CONTRATACION_RECTOR',
              fecha_creacion: '2026-12-21T11:00:00Z',
              inferido: false,
            },
            acta: { id: 3, documento_id: 501, documento_enlace: 'enlace-501' },
          }),
        }),
      );
      estados.registrarEvento.mockReturnValue(
        of({ Data: { estado: { codigo: 'EN_REVISION_JEFE' } } }),
      );
      await cargar();
    });

    it('muestra el motivo, la indicación y el botón "Cargar acta corregida y enviar al jefe"', () => {
      expect(texto()).toContain('Motivo del rechazo: Falta un amparo');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-nota="rechazada"]',
        ),
      ).not.toBeNull();
      expect(botones()).toEqual(['Cargar acta corregida y enviar al jefe']);
      expect(texto()).toContain('Ver acta');
    });

    it('abre el formulario: descarga el acta con los datos corregidos (generada, no la vigente)', async () => {
      await component.elegir(REENVIAR);
      fixture.detectChanges();
      expect(texto()).toContain('Descargue el acta con los datos corregidos.');
      expect(texto()).toContain('Fírmela por fuera del sistema.');
      const descargar = jest
        .spyOn(archivoPdf, 'descargarPdf')
        .mockImplementation(() => undefined);
      await component.descargarParaFirmar(REENVIAR);
      expect(polizas.getActaAprobacionPoliza).toHaveBeenCalledWith(5, 9);
      expect(polizas.getDocumentoGestor).not.toHaveBeenCalled();
      expect(descargar).toHaveBeenCalled();
    });

    it('sube el PDF y envía enviar-a-jefe con el documento; la confirmación dice acta corregida', async () => {
      await component.elegir(REENVIAR);
      component.archivo = archivo();
      await component.enviarFormulario();

      expect(alertas.showConfirmAlert.mock.calls[0][0]).toContain(
        'acta corregida y firmada',
      );
      expect(polizas.subirActaFirmada).toHaveBeenCalledWith(
        5,
        9,
        PDF,
        'abogado',
      );
      expect(estados.registrarEvento).toHaveBeenCalledWith(9, {
        evento: 'enviar-a-jefe',
        usuario_id: 7,
        usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
        documento: { documento_id: 501, documento_enlace: 'enlace-501' },
      });
    });

    it('sin archivo no envía nada', async () => {
      await component.elegir(REENVIAR);
      await component.enviarFormulario();
      expect(component.errorArchivo).toBeTruthy();
      expect(polizas.subirActaFirmada).not.toHaveBeenCalled();
      expect(estados.registrarEvento).not.toHaveBeenCalled();
    });

    it('si falla el MID, el reintento no vuelve a subir el archivo', async () => {
      estados.registrarEvento.mockReturnValueOnce(
        throwError(() => ({
          status: 502,
          details: {
            Message: 'No se pudo registrar EN_REVISION_JEFE',
            Data: null,
          },
        })),
      );
      await component.elegir(REENVIAR);
      component.archivo = archivo();
      await component.enviarFormulario();
      expect(alertas.showErrorAlert).toHaveBeenCalledWith(
        expect.stringContaining('no se vuelve a subir'),
        'Error',
        undefined,
      );
      await component.enviarFormulario();
      expect(polizas.subirActaFirmada).toHaveBeenCalledTimes(1);
      expect(estados.registrarEvento).toHaveBeenCalledTimes(2);
    });
  });

  it('EN_REVISION_SUPERVISOR sin acciones (paso deshabilitado): no dice que falte una aprobación, sin botones', async () => {
    estados.consultar.mockReturnValue(
      of({ Data: consulta('EN_REVISION_SUPERVISOR', []) }),
    );
    await cargar();
    const nota = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-nota="en-revision-supervisor"]',
    );
    expect(nota?.textContent).toContain('El supervisor continúa con el acta de inicio');
    expect(nota?.textContent?.toLowerCase()).not.toContain('pendiente');
    expect((fixture.nativeElement as HTMLElement).textContent?.toLowerCase()).not.toContain(
      'aprobación del supervisor'
    );
    expect(botones()).toEqual([]);
  });

  it('enviar al jefe pide confirmación, sin documento ni motivo', async () => {
    estados.consultar.mockReturnValue(of({ Data: consulta('ACTA_REGISTRADA', [ENVIAR]) }));
    await cargar();
    expect(botones()).toEqual(['Enviar al jefe']);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-nota="rechazada"]',
      ),
    ).toBeNull();
    await component.elegir(ENVIAR);

    expect(alertas.showConfirmAlert).toHaveBeenCalled();
    expect(estados.registrarEvento).toHaveBeenCalledWith(9, {
      evento: 'enviar-a-jefe',
      usuario_id: 7,
      usuario_rol: 'ABOGADO_CONTRATACION_RECTOR',
    });
  });

  it('bloquea el doble clic: un solo evento mientras se ejecuta', async () => {
    estados.consultar.mockReturnValue(of({ Data: consulta('ACTA_REGISTRADA', [ENVIAR]) }));
    await cargar();

    await Promise.all([component.ejecutar(ENVIAR), component.ejecutar(ENVIAR)]);

    expect(estados.registrarEvento).toHaveBeenCalledTimes(1);
  });

  it('supervisor: rechaza con su rol tal como lo indica el MID (sin inventarlo)', async () => {
    const rechazarSupervisor = accion({
      evento: 'rechazar',
      actor: 'supervisor',
      rol: 'ROL_DEL_SUPERVISOR_QUE_DEFINE_EL_MID',
      destino: 'RECHAZADA',
      requiere_motivo: true,
      requiere_documento: false,
    });
    estados.consultar.mockReturnValue(
      of({ Data: consulta('EN_REVISION_SUPERVISOR', [rechazarSupervisor]) })
    );
    await cargar();

    expect(botones()).toEqual(['Rechazar']);
    await component.elegir(rechazarSupervisor);
    component.motivo.setValue('Falta un amparo');
    await component.enviarFormulario();
    expect(estados.registrarEvento).toHaveBeenCalledWith(9, {
      evento: 'rechazar',
      usuario_id: 7,
      usuario_rol: 'ROL_DEL_SUPERVISOR_QUE_DEFINE_EL_MID',
      motivo: 'Falta un amparo',
    });
  });

  it('dentro de un diálogo muestra las alertas en la capa del diálogo', async () => {
    const capa = document.createElement('div');
    capa.className = 'cdk-overlay-popover';
    capa.appendChild(fixture.nativeElement);
    document.body.appendChild(capa);
    estados.consultar.mockReturnValue(of({ Data: consulta('ACTA_REGISTRADA', [ENVIAR]) }));
    await cargar();

    await component.elegir(ENVIAR);

    expect(alertas.showConfirmAlert).toHaveBeenCalledWith(expect.any(String), 'Atención', capa);
    expect(alertas.showSuccessAlert).toHaveBeenCalledWith(expect.any(String), 'Operación exitosa', capa);
    capa.remove();
  });
});

describe('ActaPolizaComponent: supervisor de la dependencia', () => {
  const DEVOLVER = accion({
    evento: 'rechazar',
    actor: 'supervisor',
    rol: 'ASISTENTE_DEPENDENCIA',
    destino: 'RECHAZADA',
    requiere_motivo: true,
    requiere_documento: false,
  });
  let registrarEvento: jest.Mock;

  const crear = async (acciones: AccionPoliza[]) => {
    registrarEvento = jest.fn().mockReturnValue(of({ Data: { estado: { codigo: 'RECHAZADA' } } }));
    await TestBed.configureTestingModule({
      declarations: [ActaPolizaComponent],
      imports: [...commonPolizasTestImports],
      schemas: [...commonPolizasTestSchemas],
      providers: [
        {
          provide: EstadosPolizaService,
          useValue: {
            consultar: jest
              .fn()
              .mockReturnValue(of({ Data: consulta('EN_REVISION_SUPERVISOR', acciones) })),
            registrarEvento,
          },
        },
        { provide: PolizasService, useValue: {} },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(77) } },
        {
          provide: AlertService,
          useValue: {
            showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
            showSuccessAlert: jest.fn().mockResolvedValue(undefined),
            showErrorAlert: jest.fn(),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ActaPolizaComponent);
    fixture.componentInstance.polizaId = 9;
    await fixture.componentInstance.cargar();
    fixture.detectChanges();
    return fixture;
  };

  it('no muestra acciones si el MID no las ofrece', async () => {
    const fixture = await crear([]);
    expect(fixture.nativeElement.querySelector('.acciones')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-nota="en-revision-supervisor"]')).not.toBeNull();
  });

  it('devuelve con el rol real que indica el MID y la persona de la sesión', async () => {
    const fixture = await crear([DEVOLVER]);
    expect(fixture.nativeElement.querySelectorAll('.acciones button')).toHaveLength(1);

    await fixture.componentInstance.elegir(DEVOLVER);
    fixture.componentInstance.motivo.setValue('Falta la firma');
    await fixture.componentInstance.enviarFormulario();

    expect(registrarEvento).toHaveBeenCalledWith(9, {
      evento: 'rechazar',
      usuario_id: 77,
      usuario_rol: 'ASISTENTE_DEPENDENCIA',
      motivo: 'Falta la firma',
    });
  });
});
