import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { FormBuilder } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { RevisionContratoComponent } from './revision-contrato.component';
import { ConsultaContratoComponent } from '../consulta-contrato/consulta-contrato.component';
import { AlertService } from 'src/app/services/alert.service';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService } from 'src/app/services/contrato-general-mid.service';
import { GestionContractualCrudService } from 'src/app/services/gestion-contractual-crud.service';
import { GestorDocumentalService } from 'src/app/services/gestor-documental.service';
import { MinutasMidService } from 'src/app/services/minuta-mid.service';
import { RolService } from 'src/app/services/rol.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { MinutaDocumentoService } from 'src/app/services/minuta-documento.service';
import { UserService } from 'src/app/services/user.service';
import { environment } from 'src/environments/environment';
import { EVENTOS, ROLES, eventosDisponibles, pasosDeAprobacion } from 'src/app/utils/maquina-estados';

// AJUSTE_CONTRATISTA aún no existe en Parámetros (id 0). Aquí se simula un id para probar
// el «Sí» del abogado y el retorno a la firma del contratista (E16) como quedarán. Solo
// IDEXUD: en Rectoría las partes cierran en MINUTA_APROBADA (C17), sin revisión del abogado.
const ID_AJUSTE = 99999;
jest.mock('src/environments/environment', () => {
  const real = jest.requireActual('src/environments/environment').environment;
  return {
    environment: {
      ...real,
      ESTADOS_INTERNOS: { ...real.ESTADOS_INTERNOS, AJUSTE_CONTRATISTA: 99999 },
    },
  };
});

const { RECTORIA, IDEXUD } = environment.UNIDADES_EJECUTORAS;
const EI = environment.ESTADOS_INTERNOS;
const EG = environment.ESTADOS_GENERALES;

describe('ajuste tras la firma con AJUSTE_CONTRATISTA creado en Parámetros', () => {
  it('el id simulado está activo', () => {
    expect(EI.AJUSTE_CONTRATISTA).toBe(ID_AJUSTE);
  });

  describe('máquina de estados', () => {
    it('el abogado(a) de IDEXUD puede aprobar sin modificaciones o solicitar ajuste tras la última firma', () => {
      expect(
        eventosDisponibles(IDEXUD, EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_IDEXUD]).sort()
      ).toEqual([EVENTOS.APROBAR, EVENTOS.SOLICITAR_AJUSTE].sort());
    });

    it('Rectoría no tiene ajuste del abogado(a): ni tras la firma del contratista ni desde AJUSTE_CONTRATISTA', () => {
      expect(eventosDisponibles(RECTORIA, EI.FIRMADO_CONTRATISTA, [ROLES.ABOGADO_RECTORIA])).toEqual([]);
      expect(pasosDeAprobacion(RECTORIA, ID_AJUSTE, ROLES.ABOGADO_RECTORIA)).toEqual([]);
    });

    it('desde AJUSTE_CONTRATISTA el abogado(a) de IDEXUD envía de nuevo a firma del contratista (E16)', () => {
      expect(
        pasosDeAprobacion(IDEXUD, ID_AJUSTE, ROLES.ABOGADO_IDEXUD).map((t) => [t.destino, t.estadoGeneral])
      ).toEqual([[EI.EN_FIRMA_CONTRATISTA, EG.SUSCRITO]]);
      expect(pasosDeAprobacion(IDEXUD, ID_AJUSTE, ROLES.PROVEEDOR)).toEqual([]);
    });
  });

  describe('RevisionContratoComponent', () => {
    let mid: Record<string, jest.Mock>;
    let dialogo: { open: jest.Mock };

    async function montar(estado: number, roles: string[]) {
      mid = { postEstadoContrato: jest.fn().mockReturnValue(of({ Data: { estado: { id: 1 }, numero_contrato: '7' } })) };
      dialogo = { open: jest.fn().mockReturnValue({ afterClosed: () => of({ rechazado: true }) }) };
      TestBed.configureTestingModule({
        imports: [RouterTestingModule],
        declarations: [RevisionContratoComponent],
        providers: [
          { provide: MatDialog, useValue: dialogo },
          {
            provide: AlertService,
            useValue: {
              showErrorAlert: jest.fn(),
              showSuccessAlert: jest.fn(),
              showConfirmAlert: jest.fn().mockResolvedValue({ isConfirmed: true }),
            },
          },
          {
            provide: ContratoGeneralCrudService,
            useValue: {
              get: jest.fn().mockReturnValue(of({ Data: { unidad_ejecutora_id: IDEXUD, numero_contrato: '7' } })),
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

    it('tras la última firma, el abogado(a) ve «Solicitar ajuste» junto a «Aprobar sin modificaciones»', async () => {
      const { component, fixture } = await montar(EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_IDEXUD]);
      expect(component.mostrarBotonAjuste()).toBe(true);
      expect(component.mostrarBotonRechazo()).toBe(false);
      const texto = fixture.nativeElement.textContent;
      expect(texto).toContain('Solicitar ajuste');
      expect(texto).toContain('Aprobar sin modificaciones');
    });

    it('«Solicitar ajuste» abre el modal de motivos con la transición a AJUSTE_CONTRATISTA', async () => {
      const { component } = await montar(EI.FIRMADO_ORDENADOR, [ROLES.ABOGADO_IDEXUD]);
      component.abrirModalAjuste();
      const [, config] = dialogo.open.mock.calls[0];
      expect(config.data.transicion).toEqual(
        expect.objectContaining({ destino: ID_AJUSTE, estadoGeneral: EG.SUSCRITO })
      );
      expect(config.data.textos).toEqual(expect.objectContaining({ boton: 'Solicitar ajuste' }));
    });

    it('otros roles o estados no ven «Solicitar ajuste»', async () => {
      const { component } = await montar(EI.EN_FIRMA_CONTRATISTA, [ROLES.PROVEEDOR]);
      expect(component.mostrarBotonAjuste()).toBe(false);
    });

    it('en AJUSTE_CONTRATISTA el abogado(a) envía el contrato a firma del contratista', async () => {
      const { component } = await montar(ID_AJUSTE, [ROLES.ABOGADO_IDEXUD]);
      expect(component.textos?.accion).toBe('Enviar a firma del contratista');
      component.aprobarContrato();
      expect(mid['postEstadoContrato']).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          usuario_rol: ROLES.ABOGADO_IDEXUD,
          estado_interno_parametro_id: EI.EN_FIRMA_CONTRATISTA,
          estado_parametro_id: EG.SUSCRITO,
        })
      );
      expect(mid['postEstadoContrato']).toHaveBeenCalledTimes(1);
    });
  });

  describe('listado de contratos', () => {
    it('en AJUSTE_CONTRATISTA el abogado(a) de la unidad ve «Revisar Contrato» para reenviarlo', () => {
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
      const component = TestBed.createComponent(ConsultaContratoComponent).componentInstance;
      component.rolActivo = 'ABOGADO';
      const enAjuste = { id: 42, unidad_ejecutora_id: IDEXUD, estados: { estado_interno_parametro_id: ID_AJUSTE } };

      component.roles = [ROLES.ABOGADO_IDEXUD];
      expect(component.getAccionesPorRolYEstado(enAjuste)).toContain('Revisar Contrato');
      component.roles = [ROLES.ABOGADO_RECTORIA];
      expect(component.getAccionesPorRolYEstado(enAjuste)).not.toContain('Revisar Contrato');
    });
  });
});
