import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { RevisionContratoComponent } from './revision-contrato.component';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { GestionContractualCrudService } from 'src/app/services/gestion-contractual-crud.service';
import { GestorDocumentalService } from 'src/app/services/gestor-documental.service';
import { MinutasMidService } from 'src/app/services/minuta-mid.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';
import { ROLES } from 'src/app/utils/maquina-estados';

// ENVIADO_SIN_APROBACION y EN_REVISION_CONTRAPARTES aún no existen en Parámetros (id 0). Aquí se
// simulan sus ids para probar el botón del jefe en la revisión (C6 + C8) como quedará:
// el envío continúa a firma de las partes.
const ID_SIN_APROBACION = 99998;
jest.mock('src/environments/environment', () => {
  const real = jest.requireActual('src/environments/environment').environment;
  return {
    environment: {
      ...real,
      ESTADOS_INTERNOS: {
        ...real.ESTADOS_INTERNOS,
        ENVIADO_SIN_APROBACION: 99998,
        EN_REVISION_CONTRAPARTES: 99997,
      },
    },
  };
});

const { RECTORIA, IDEXUD } = environment.UNIDADES_EJECUTORAS;
const EI = environment.ESTADOS_INTERNOS;
const EG = environment.ESTADOS_GENERALES;

describe('RevisionContratoComponent: continuar sin aprobación del jefe (#437)', () => {
  let mid: Record<string, jest.Mock>;
  let dialogo: { open: jest.Mock };
  let alertas: Record<string, jest.Mock>;

  async function montar(unidad: number, estado: number, roles: string[]) {
    mid = { postEstadoContrato: jest.fn().mockReturnValue(of({ Data: { estado: { id: 1 }, numero_contrato: '7' } })) };
    dialogo = { open: jest.fn().mockReturnValue({ afterClosed: () => of({ rechazado: true }) }) };
    alertas = {
      showErrorAlert: jest.fn(),
      showSuccessAlert: jest.fn(),
      showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
    };
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [RevisionContratoComponent],
      providers: [
        { provide: MatDialog, useValue: dialogo },
        { provide: AlertService, useValue: alertas },
        {
          provide: ContratoGeneralCrudService,
          useValue: {
            get: jest.fn().mockReturnValue(of({ Data: { unidad_ejecutora_id: unidad, numero_contrato: '' } })),
            getEstados: jest.fn().mockReturnValue(of({ Data: [{ estado_interno_parametro_id: estado }] })),
          },
        },
        { provide: GestionContractualCrudService, useValue: { getDocumentos: jest.fn().mockReturnValue(of({ Data: [] })) } },
        { provide: ContratoGeneralMidService, useValue: mid },
        { provide: GestorDocumentalService, useValue: { getDocumento: jest.fn() } },
        { provide: MinutasMidService, useValue: { getMinutaPdf: jest.fn().mockReturnValue(of('JVBERi0xLjQK')) } },
        { provide: RolService, useValue: { getRol: () => roles } },
        { provide: UserService, useValue: { getPersonaId: jest.fn().mockResolvedValue(9) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(RevisionContratoComponent);
    const component = fixture.componentInstance;
    component.contrato_general_id = 42;
    jest.spyOn(component, 'getIdContratoUrl').mockImplementation(() => undefined);
    fixture.detectChanges();
    await new Promise((resuelto) => setTimeout(resuelto));
    fixture.detectChanges();
    return { component, fixture };
  }

  it('el id simulado está activo', () => {
    expect(EI.ENVIADO_SIN_APROBACION).toBe(ID_SIN_APROBACION);
  });

  it('el jefe de Rectoría en EN_REVISION_JEFE ve «Continuar sin aprobación» junto a aprobar y rechazar', async () => {
    const { component, fixture } = await montar(RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA]);
    expect(component.mostrarBotonSinAprobacion()).toBe(true);
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Continuar sin aprobación');
    expect(texto).toContain('Rechazar Contrato');
    expect(texto).toContain('Aprobar y Enviar a Firma');
  });

  it('registra ENVIADO_SIN_APROBACION en el modal de motivos y luego EN_REVISION_CONTRAPARTES, sin APROBADO_JEFE', async () => {
    const { component } = await montar(RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA]);
    dialogo.open
      .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
      .mockReturnValueOnce({ afterClosed: () => of({ rechazado: true }) });
    await component.abrirModalSinAprobacion();

    const [, config] = dialogo.open.mock.calls[1];
    expect(config.data.transicion).toEqual(
      expect.objectContaining({ destino: ID_SIN_APROBACION, estadoGeneral: EG.POR_SUSCRIBIR })
    );
    expect(config.data.textos).toEqual(expect.objectContaining({ boton: 'Continuar sin aprobación' }));

    const cambios = mid['postEstadoContrato'].mock.calls.map(([, c]) => c);
    expect(cambios).toEqual([
      expect.objectContaining({
        usuario_rol: ROLES.JEFE_RECTORIA,
        estado_interno_parametro_id: EI.EN_REVISION_CONTRAPARTES,
        estado_parametro_id: EG.SUSCRITO,
      }),
    ]);
    expect(cambios.some((c) => c.estado_interno_parametro_id === EI.APROBADO_JEFE)).toBe(false);
    expect(alertas['showSuccessAlert']).toHaveBeenCalled();
  });

  it('si el MID no registra la decisión, no envía a firma', async () => {
    const { component } = await montar(RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA]);
    dialogo.open
      .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
      .mockReturnValueOnce({ afterClosed: () => of({ rechazado: false, mensaje: 'El estado del contrato cambió' }) });
    await component.abrirModalSinAprobacion();
    expect(alertas['showErrorAlert']).toHaveBeenCalledWith('El estado del contrato cambió', 'Por favor, intente de nuevo');
    expect(mid['postEstadoContrato']).not.toHaveBeenCalled();
  });

  it('si falla el envío a firma, queda pendiente y el botón principal lo reintenta', async () => {
    const { component, fixture } = await montar(RECTORIA, EI.EN_REVISION_JEFE, [ROLES.JEFE_RECTORIA]);
    dialogo.open
      .mockReturnValueOnce({ afterClosed: () => of({ confirmado: true }) })
      .mockReturnValueOnce({ afterClosed: () => of({ rechazado: true }) });
    mid['postEstadoContrato'].mockReturnValueOnce(throwError(() => ({ status: 500 })));
    await component.abrirModalSinAprobacion();
    expect(component.cambioPendiente?.cambio).toEqual(
      expect.objectContaining({ estado_interno_parametro_id: EI.EN_REVISION_CONTRAPARTES })
    );
    expect(component.mostrarBotones).toBe(true);

    // C6 quedó registrado: solo queda el reintento del envío y, antes de la firma del ordenador (#456), rechazar.
    expect(component.estadoInternoActual).toBe(ID_SIN_APROBACION);
    expect(component.mostrarBotonSinAprobacion()).toBe(false);
    expect(component.mostrarBotonRechazo()).toBe(true);
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Enviar a Firma');
    expect(texto).not.toContain('Aprobar y Enviar a Firma');

    component.aprobarContrato();
    const destinos = mid['postEstadoContrato'].mock.calls.map(([, c]) => c.estado_interno_parametro_id);
    expect(destinos).toEqual([EI.EN_REVISION_CONTRAPARTES, EI.EN_REVISION_CONTRAPARTES]);
    expect(component.cambioPendiente).toBeNull();
  });

  it('al recargar en ENVIADO_SIN_APROBACION, el jefe completa el envío a firma y conserva rechazo antes de la firma del ordenador (#456)', async () => {
    const { component, fixture } = await montar(RECTORIA, ID_SIN_APROBACION, [ROLES.JEFE_RECTORIA]);
    expect(component.mostrarBotones).toBe(true);
    expect(component.mostrarBotonSinAprobacion()).toBe(false);
    expect(component.mostrarBotonRechazo()).toBe(true);
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Enviar a Firma');
    expect(texto).not.toContain('Aprobar y Enviar a Firma');

    component.aprobarContrato();
    const cambios = mid['postEstadoContrato'].mock.calls.map(([, c]) => c);
    expect(cambios).toEqual([
      expect.objectContaining({
        usuario_rol: ROLES.JEFE_RECTORIA,
        estado_interno_parametro_id: EI.EN_REVISION_CONTRAPARTES,
        estado_parametro_id: EG.SUSCRITO,
      }),
    ]);
  });

  it('otros roles, estados o unidades no ven el botón', async () => {
    const abogado = await montar(RECTORIA, EI.EN_REVISION_JEFE, [ROLES.ABOGADO_RECTORIA]);
    expect(abogado.component.mostrarBotonSinAprobacion()).toBe(false);

    TestBed.resetTestingModule();
    const ordenador = await montar(RECTORIA, EI.EN_FIRMA_ORDENADOR, [ROLES.ORDENADOR]);
    expect(ordenador.component.mostrarBotonSinAprobacion()).toBe(false);

    TestBed.resetTestingModule();
    const jefeIdexud = await montar(IDEXUD, EI.EN_REVISION_JEFE, [ROLES.JEFE_IDEXUD]);
    expect(jefeIdexud.component.mostrarBotonSinAprobacion()).toBe(false);
    jefeIdexud.component.abrirModalSinAprobacion();
    expect(dialogo.open).not.toHaveBeenCalled();
  });
});
