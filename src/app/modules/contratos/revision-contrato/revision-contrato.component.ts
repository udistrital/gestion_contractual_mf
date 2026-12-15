import { Component } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import {
  ModalMotivosRechazoComponent,
  TextosModalMotivos,
} from './modal-motivos-rechazo/modal-motivos-rechazo.component';
import { AlertService } from 'src/app/services/alert.service';
import { environment } from 'src/environments/environment';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { GestionContractualCrudService } from 'src/app/services/gestion-contractual-crud.service';
import {
  CambioEstadoContrato,
  DocumentoContrato,
} from 'src/app/types/types';
import { GestorDocumentalService } from 'src/app/services/gestor-documental.service';
import { RolService } from 'src/app/services/rol.service';
import { UserService } from 'src/app/services/user.service';
import { ActivatedRoute } from '@angular/router';
import { textosMensaje } from 'src/app/utils/rolesEstados';
import {
  EVENTOS,
  TransicionEstado,
  pasosDeAprobacion,
  rolEnTurno,
  transicionActiva,
} from 'src/app/utils/maquina-estados';
import { SubirArchivoComponent } from './cargar-archivo/cargar-archivo.component';
import { forkJoin } from 'rxjs';
import { ContratoGeneralMidService, motivoDelMid } from 'src/app/services/contrato-general-mid.service';
import { esErrorMinuta, mensajeDeErrorMinuta } from 'src/app/services/minuta-mid.service';
import { MinutaDocumento, MinutaDocumentoService } from 'src/app/services/minuta-documento.service';
import { MENSAJES_MINUTA } from 'src/app/core/constants/mensajes-minuta';
import { etiquetaOrigenMinuta, fechaDdMmAaaa } from 'src/app/utils/minuta-estado';

type OrigenMinuta = MinutaDocumento['origen'];

/** Estado de la pestaña Minuta. */
export type EstadoMinuta =
  | { tipo: 'cargando' }
  | { tipo: 'documento'; origen: OrigenMinuta; fecha: string | null }
  | { tipo: 'error'; mensaje: string; reintentable: boolean }
  | { tipo: 'sin-documento' };

@Component({
    selector: 'app-revision-contrato',
    templateUrl: './revision-contrato.component.html',
    styleUrls: ['./revision-contrato.component.css'],
    standalone: false
})
export class RevisionContratoComponent {
  isLoading = false;
  selectedTab: number = 0;
  tabs: string[] = ['Minuta', 'Documentos'];
  documentos = { minuta: '', documentos_precontractuales: '' };
  estadoMinuta: EstadoMinuta = { tipo: 'cargando' };
  contrato_general_id = 0;
  unidad_ejecutora_id = 0;
  numero_contrato: string = '';
  usuario_id: number = 0;
  roles: string[] = [];
  estadoInternoActual: number = 0;
  estadoInternoAnterior: number = 0;
  mostrarBotones: boolean = false;
  guardando: boolean = false;
  cambioPendiente: { cambio: CambioEstadoContrato; numeroAntes: string } | null = null;
  textos: any;

  constructor(
    public dialog: MatDialog,
    private route: ActivatedRoute,
    private alertService: AlertService,
    private contratoGeneralCrudService: ContratoGeneralCrudService,
    private gestionContractualCrudService: GestionContractualCrudService,
    private contratoGeneralMidService: ContratoGeneralMidService,
    private gestorDocumentalService: GestorDocumentalService,
    private minutaDocumentoService: MinutaDocumentoService,
    private rolService: RolService,
    private userService: UserService
  ) {}

  ngOnInit(): void {
    this.roles = this.rolService.getRol() || [];
    if (this.roles.length === 0 && typeof this.rolService.cargarRol === 'function') {
      this.rolService
        .cargarRol()
        .then(() => {
          this.roles = this.rolService.getRol() || [];
          this.getTextosMensajes();
        })
        .catch(() => undefined);
    }
    this.getIdContratoUrl();
    this.getIdUsuario();
    this.getDocumentosPrecontractuales();
    // La minuta depende del estado interno (regla del 18/11): se pide al conocerlo.
    this.cargarDatosIniciales();
  }

  private handleError(message: string, error: any, callback?: () => void) {
    console.error(message, error);
    this.alertService.showErrorAlert(message);
    if (callback) callback();
  }

  selectTab(index: number) {
    this.selectedTab = index;
  }

  getIdContratoUrl() {
    const id = this.route.snapshot.paramMap.get('contratoId');
    this.contrato_general_id = id ? Number(id) : 0;
  }

  getIdUsuario() {
    this.userService.getPersonaId().then((usuario_id) => {
      this.usuario_id = usuario_id;
    });
  }

  /** Rol con el que el usuario actúa en este contrato, según su unidad ejecutora y estado. */
  getRolPorEstado(): string {
    return rolEnTurno(this.unidad_ejecutora_id, this.estadoInternoActual, this.roles);
  }

  /** Rechazo permitido por la máquina de estados para el rol en turno, o `null`. */
  private transicionRechazo(): TransicionEstado | null {
    const rol = this.getRolPorEstado();
    if (!rol) return null;
    return transicionActiva(this.unidad_ejecutora_id, this.estadoInternoActual, EVENTOS.RECHAZAR, rol);
  }

  cargarDatosIniciales() {
    this.cambioPendiente = null;
    this.mostrarBotones = false;
    if (!this.contrato_general_id) {
      this.estadoMinuta = { tipo: 'sin-documento' };
      return;
    }
    forkJoin({
      contrato: this.contratoGeneralCrudService.get(this.contrato_general_id),
      // Estados del contrato, del más reciente al más antiguo.
      estadosContrato: this.contratoGeneralCrudService.getEstados({
        query: `contrato_general_id.id:${this.contrato_general_id},activo:true`,
        sortby: 'fecha_creacion,id',
        order: 'desc',
        limit: 0,
      }),
    }).subscribe({
      next: ({ contrato, estadosContrato }: any) => {
        this.cambioPendiente = null;
        this.mostrarBotones = false;
        const contratoData = contrato?.Data;
        if (contratoData) {
          this.unidad_ejecutora_id = contratoData.unidad_ejecutora_id || 0;
          this.numero_contrato = contratoData.numero_contrato || this.numero_contrato || '';
        }

        const estados = estadosContrato?.Data || [];

        if (estados.length > 0) {
          this.estadoInternoActual =
            estados[0].estado_interno_parametro_id || 0;
          this.estadoInternoAnterior =
            estados[1]?.estado_interno_parametro_id || 0;
        }

        this.getTextosMensajes();
        this.getMinuta();
      },
      error: (error) => {
        console.warn('Error al cargar datos iniciales del contrato:', error);
        // Sin estado conocido se genera con los datos actuales (lo más conservador).
        this.getMinuta();
      },
    });
  }

  private getTextosMensajes() {
    const rol = this.getRolPorEstado();
    this.textos =
      textosMensaje[this.unidad_ejecutora_id]?.[rol]?.[
        this.estadoInternoActual
      ];
    this.mostrarBotones = Boolean(this.textos);
  }


  getDocumento(
    tipoDocumento: number,
    callback: (file: any) => void,
    errorMessage: string
  ) {
    this.isLoading = true;
    this.gestionContractualCrudService
      .getDocumentos(this.consultaDocumentoVigente(tipoDocumento))
      .subscribe({
        next: (documentos: any) => {
          const docsList = documentos?.Data || [];
          const documentoActual = docsList[0];
          if (documentoActual?.documento_enlace) {
            this.gestorDocumentalService
              .getDocumento(documentoActual.documento_enlace)
              .subscribe({
                next: (response: any) => {
                  if (response?.file) {
                    callback(response.file);
                  }
                  this.isLoading = false;
                },
                error: (error) => {
                  console.warn(errorMessage, error);
                  this.isLoading = false;
                },
              });
          } else {
            this.isLoading = false;
          }
        },
        error: (error) => {
          console.warn('No se encontraron documentos en gestor documental:', error);
          this.isLoading = false;
        },
      });
  }

  /** Documento vigente del contrato para un tipo: el más reciente activo. */
  private consultaDocumentoVigente(tipoDocumentoId: number) {
    return {
      query:
        `entidad_tipo:contrato_general,entidad_id:${this.contrato_general_id},` +
        `tipo_documento_id:${tipoDocumentoId},activo:true`,
      sortby: 'fecha_creacion,id',
      order: 'desc',
      limit: 1,
    };
  }

  /**
   * Minuta según el estado interno (MinutaDocumentoService): en Borrador o
   * Rechazado se genera; desde En revisión del jefe, la última cargada (la del
   * envío al jefe o la que cargó el flujo después) o, si no hay, la generada.
   * Se llama cuando el estado ya se conoce.
   */
  getMinuta() {
    if (!this.contrato_general_id) {
      this.estadoMinuta = { tipo: 'sin-documento' };
      return;
    }
    this.estadoMinuta = { tipo: 'cargando' };
    this.documentos.minuta = '';
    this.minutaDocumentoService
      .obtenerMinuta(this.contrato_general_id, this.estadoInternoActual)
      .subscribe({
        next: (minuta) => this.mostrarMinuta(minuta.base64, minuta.origen, minuta.fecha),
        error: (error: unknown) => {
          this.documentos.minuta = '';
          this.estadoMinuta = {
            tipo: 'error',
            mensaje: mensajeDeErrorMinuta(error),
            reintentable: esErrorMinuta(error) ? error.reintentable : true,
          };
        },
      });
  }

  /** Borra el documento anterior y vuelve a pedir la minuta. */
  reintentarMinuta() {
    this.documentos.minuta = '';
    this.getMinuta();
  }

  /** El visor no pudo mostrar el PDF (base64 o PDF dañado). */
  onErrorVisorMinuta() {
    this.documentos.minuta = '';
    this.estadoMinuta = { tipo: 'error', mensaje: MENSAJES_MINUTA.invalida, reintentable: true };
  }

  private mostrarMinuta(base64: string, origen: OrigenMinuta, fechaCreacion?: unknown) {
    this.documentos.minuta = base64;
    this.estadoMinuta = { tipo: 'documento', origen, fecha: fechaDdMmAaaa(fechaCreacion) };
  }

  /** Texto sobre el visor según de dónde salió la minuta. */
  get etiquetaOrigenMinuta(): string {
    if (this.estadoMinuta.tipo !== 'documento') return '';
    return etiquetaOrigenMinuta(this.estadoMinuta.origen, this.estadoMinuta.fecha ?? undefined);
  }

  get mensajeErrorMinuta(): string {
    return this.estadoMinuta.tipo === 'error' ? this.estadoMinuta.mensaje : '';
  }

  get minutaReintentable(): boolean {
    return this.estadoMinuta.tipo === 'error' && this.estadoMinuta.reintentable;
  }

  getDocumentosPrecontractuales() {
    this.gestionContractualCrudService
      .getDocumentos(
        this.consultaDocumentoVigente(
          environment.TIPO_DOCUMENTO_ID_PARAMETROS.DOCUMENTOS_PRECONTRACTUALES
        )
      )
      .subscribe({
        next: (documentos: any) => {
          const docsList = documentos?.Data || [];
          const documentoActual = docsList[0];
          if (documentoActual?.documento_enlace) {
            this.gestorDocumentalService
              .getDocumento(documentoActual.documento_enlace)
              .subscribe({
                next: (response: any) => {
                  if (response?.file) {
                    this.documentos.documentos_precontractuales = response.file;
                  }
                },
                error: (error) =>
                  console.warn('Error al obtener documentos precontractuales:', error),
              });
          }
        },
        error: (error) => {
          console.warn('No se encontraron documentos precontractuales en gestor:', error);
        },
      });
  }

  /** Solo se ofrece el rechazo donde la matriz lo permite (no en E13 ni en la revisión del abogado). */
  mostrarBotonRechazo(): boolean {
    return this.transicionRechazo() !== null;
  }

  /**
   * «Sí» del abogado(a) a «¿Requiere alguna modificación?» tras la última firma (C12/E14).
   * Oculto mientras AJUSTE_CONTRATISTA no tenga id en Parámetros.
   */
  private transicionAjuste(): TransicionEstado | null {
    const rol = this.getRolPorEstado();
    if (!rol) return null;
    return transicionActiva(
      this.unidad_ejecutora_id,
      this.estadoInternoActual,
      EVENTOS.SOLICITAR_AJUSTE,
      rol
    );
  }

  mostrarBotonAjuste(): boolean {
    return this.transicionAjuste() !== null;
  }

  /** El jefe no da su visto bueno, pero el contrato continúa (C15, #437). */
  private transicionSinAprobacion(): TransicionEstado | null {
    const rol = this.getRolPorEstado();
    if (!rol) return null;
    return transicionActiva(
      this.unidad_ejecutora_id,
      this.estadoInternoActual,
      EVENTOS.CONTINUAR_SIN_APROBACION,
      rol
    );
  }

  mostrarBotonSinAprobacion(): boolean {
    return this.transicionSinAprobacion() !== null;
  }

  requiereCargueArchivo(): boolean {
    return Boolean(this.textos?.requiereArchivo);
  }

  async ejecutarAccionAprobacion(): Promise<void> {
    if (this.guardando) return;

    if (this.cambioPendiente) {
      this.aprobarContrato();
      return;
    }

    if (this.requiereCargueArchivo()) {
      this.abrirModalCargarArchivo();
      return;
    }

    const confirmacion = await this.alertService.showConfirmAlert(
      this.textos?.confirmacion || '¿Está seguro(a) de continuar con esta acción?',
      'Confirmar Acción'
    );
    if (confirmacion?.isConfirmed) {
      this.aprobarContrato();
    }
  }

  abrirModalCargarArchivo(): void {
    if (this.guardando) return;
    const dialog = this.dialog.open(SubirArchivoComponent, {
      width: '800px',
      data: {
        textos: this.textos,
        datos: {
          nombre: `MINUTA ${this.contrato_general_id}`,
          descripcion: `Cargue de minuta, contrato general id ${this.contrato_general_id}`,
          contrato_general_id: this.contrato_general_id,
          usuario_id: this.usuario_id,
          usuario_rol: this.getRolPorEstado(),
        },
      },
    });

    dialog.afterClosed().subscribe((result) => {
      if (result?.confirmado) {
        this.aprobarContrato();
      }
    });
  }

  abrirModalRechazo(): void {
    const transicion = this.transicionRechazo();
    // IDEXUD (E8): si el contratista no está de acuerdo con lo pactado, el contrato pasa a DECLINADO.
    if (transicion?.destino === environment.ESTADOS_INTERNOS.DECLINADO) {
      this.abrirModalMotivos(
        transicion,
        {
          etiqueta: 'Motivo del desacuerdo con lo pactado',
          boton: 'Declinar',
          confirmacion: '¿Está seguro(a) de no aceptar lo pactado? El contrato se declina y el trámite termina.',
        },
        {
          exito: 'El contrato fue declinado',
          titulo: 'CONTRATO DECLINADO',
          error: 'Error al declinar el contrato',
        }
      );
      return;
    }
    this.abrirModalMotivos(transicion, undefined, {
      exito: 'El contrato fue rechazado',
      titulo: 'CONTRATO RECHAZADO',
      error: 'Error al rechazar contrato',
    });
  }

  /** El abogado(a) indica qué se debe ajustar; el contrato pasa a AJUSTE_CONTRATISTA. */
  abrirModalAjuste(): void {
    this.abrirModalMotivos(
      this.transicionAjuste(),
      {
        etiqueta: 'Modificaciones requeridas',
        boton: 'Solicitar ajuste',
        confirmacion: '¿Confirma que el contrato firmado o la póliza requieren modificación?',
      },
      {
        exito: 'Se registró la solicitud de ajuste del contrato',
        titulo: 'AJUSTE SOLICITADO',
        error: 'Error al solicitar el ajuste del contrato',
      }
    );
  }

  /**
   * El jefe continúa sin aprobación (#437): el modal registra SIN_APROBACION_JEFE (C15) con el
   * motivo y luego se envía al ordenador del gasto (C16), sin pasar por APROBADO_JEFE.
   */
  abrirModalSinAprobacion(): void {
    const transicion = this.transicionSinAprobacion();
    const rol = this.getRolPorEstado();
    const envio = transicion
      ? transicionActiva(this.unidad_ejecutora_id, transicion.destino, EVENTOS.ENVIAR_A_ORDENADOR, rol)
      : null;
    if (!transicion || !envio) return;
    this.abrirModalMotivos(
      transicion,
      {
        etiqueta: 'Motivo para continuar sin aprobación',
        boton: 'Continuar sin aprobación',
        confirmacion:
          '¿Confirma que el contrato continúa sin su aprobación? Se enviará al ordenador del gasto.',
      },
      {
        exito: '',
        titulo: '',
        error: 'No fue posible continuar el contrato sin aprobación',
      },
      () => {
        // C15 ya quedó registrado: el estado local pasa a SIN_APROBACION_JEFE para que, si el
        // envío falla, solo quede el reintento «Enviar a Ordenador» (no aprobar ni rechazar).
        this.estadoInternoAnterior = this.estadoInternoActual;
        this.estadoInternoActual = transicion.destino;
        this.getTextosMensajes();
        this.mostrarBotones = false;
        this.guardando = true;
        this.crearEstadoContrato({
          usuario_id: this.usuario_id,
          usuario_rol: rol,
          estado_parametro_id: envio.estadoGeneral,
          estado_interno_parametro_id: envio.destino,
        });
      }
    );
  }

  /**
   * Acción con motivo obligatorio (rechazo, solicitud de ajuste o continuar sin aprobación) en el
   * modal de motivos. `alRegistrar` reemplaza el aviso de éxito cuando sigue otro paso.
   */
  private abrirModalMotivos(
    transicion: TransicionEstado | null,
    textos: TextosModalMotivos | undefined,
    mensajes: { exito: string; titulo: string; error: string },
    alRegistrar?: () => void
  ): void {
    if (this.guardando || !transicion) return;
    const dialogRef = this.dialog.open(ModalMotivosRechazoComponent, {
      width: '70vw',
      data: {
        usuario_id: this.usuario_id,
        rol: this.getRolPorEstado(),
        contrato_general_id: this.contrato_general_id,
        transicion,
        textos,
      },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        if (result?.rechazado) {
          // El estado cambió: un paso que había quedado pendiente ya no aplica.
          this.cambioPendiente = null;
          this.guardando = false;
          this.mostrarBotones = false;
          if (alRegistrar) {
            alRegistrar();
            return;
          }
          this.alertService.showSuccessAlert(mensajes.exito, mensajes.titulo);
          this.cargarDatosIniciales();
        } else {
          this.guardando = false;
          this.alertService.showErrorAlert(
            result?.mensaje || mensajes.error,
            'Por favor, intente de nuevo'
          );
        }
      }
    });
  }

  aprobarContrato() {
    if (this.guardando) return;
    this.guardando = true;
    this.mostrarBotones = false;

    if (this.cambioPendiente) {
      const { cambio, numeroAntes } = this.cambioPendiente;
      this.crearEstadoContrato(
        { ...cambio, usuario_id: cambio.usuario_id || this.usuario_id },
        numeroAntes
      );
      return;
    }

    // La máquina de estados da el estado de la aprobación y, si sigue un envío o un paso
    // automático del mismo actor, el siguiente (un clic, dos estados).
    const rol = this.getRolPorEstado();
    const pasos = rol
      ? pasosDeAprobacion(this.unidad_ejecutora_id, this.estadoInternoActual, rol)
      : [];

    if (!pasos.length) {
      this.guardando = false;
      this.mostrarBotones = true;
      return;
    }

    const [primero, siguiente] = pasos;
    const cambio: CambioEstadoContrato = {
      usuario_id: this.usuario_id,
      usuario_rol: rol,
      estado_parametro_id: primero.estadoGeneral,
      estado_interno_parametro_id: primero.destino,
    };

    if (siguiente) {
      this.crearEstadoAutomaticoContrato(cambio, siguiente);
    } else {
      this.crearEstadoContrato(cambio);
    }
  }

  // Los estados se registran en el MID, que valida la transición con la máquina de estados
  // y, al pasar a SUSCRITO, asigna el número de contrato. El MF no lo calcula ni lo envía.
  crearEstadoAutomaticoContrato(cambio: CambioEstadoContrato, siguiente: TransicionEstado) {
    const numeroAntes = this.numero_contrato;
    this.contratoGeneralMidService
      .postEstadoContrato(this.contrato_general_id, cambio)
      .subscribe({
        next: (response: any) => {
          if (response?.Data?.estado?.id) {
            this.recibirNumero(response);
            const segundoCambio: CambioEstadoContrato = {
              ...cambio,
              estado_parametro_id: siguiente.estadoGeneral,
              estado_interno_parametro_id: siguiente.destino,
            };
            this.cambioPendiente = { cambio: segundoCambio, numeroAntes };
            this.crearEstadoContrato(segundoCambio, numeroAntes);
          } else {
            this.guardando = false;
            this.mostrarBotones = true;
            this.alertService.showErrorAlert('Error al crear estado automático');
          }
        },
        error: (error) => {
          this.guardando = false;
          this.mostrarBotones = true;
          this.handleError(motivoDelMid(error, 'Error al crear estado automático'), error);
        },
      });
  }

  crearEstadoContrato(cambio: CambioEstadoContrato, numeroAntes = this.numero_contrato) {
    this.contratoGeneralMidService
      .postEstadoContrato(this.contrato_general_id, cambio)
      .subscribe({
        next: (response: any) => {
          this.guardando = false;
          if (response?.Data?.estado?.id) {
            this.cambioPendiente = null;
            this.recibirNumero(response);
            const numeroNuevo = this.numero_contrato !== numeroAntes ? this.numero_contrato : '';
            this.alertService.showSuccessAlert(
              numeroNuevo
                ? `${this.textos.enviado}. Número de contrato: ${numeroNuevo}`
                : this.textos.enviado,
              'CONTRATO ENVIADO'
            );
            this.cargarDatosIniciales();
          } else {
            this.cambioPendiente = { cambio, numeroAntes };
            this.mostrarBotones = true;
            this.alertService.showErrorAlert('Error al crear estado de contrato');
          }
        },
        error: (error) => {
          this.cambioPendiente = { cambio, numeroAntes };
          this.guardando = false;
          this.mostrarBotones = true;
          this.handleError(motivoDelMid(error, 'Error al crear estado de contrato'), error);
        },
      });
  }

  private recibirNumero(response: any) {
    const numero = response?.Data?.numero_contrato;
    if (numero) this.numero_contrato = numero;
  }
}
