import {
  ChangeDetectorRef,
  Component,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ParametrosService } from 'src/app/services/parametros.service';
import { environment } from 'src/environments/environment';
import { aFechaCrud, desdeFechaCrud } from 'src/app/utils/fechas-crud';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ContratoGeneralMidService, motivoDelMid } from 'src/app/services/contrato-general-mid.service';
import {
  EVENTOS,
  TransicionEstado,
  rolEnTurno,
  transicionActiva,
} from 'src/app/utils/maquina-estados';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { RolService } from 'src/app/services/rol.service';
import { AlertService } from 'src/app/services/alert.service';
import { UserService } from 'src/app/services/user.service';
import { PolizasService } from 'src/app/services/polizas.service';
import { firstValueFrom } from 'rxjs';
import {
  MENSAJE_SIN_UNIDAD_PERMITIDA,
  UnidadesPermitidasService,
} from 'src/app/services/unidades-permitidas.service';
import {
  ApiResponse,
  ContratoGeneral,
  ParametroResponse,
  SimpleItem,
} from 'src/app/types/types';
import {
  filtrarRegimenesContratacion,
  filtrarTiposContrato,
  resolverProcedimientoOtrosId,
} from '../selectores-registro.utils';
import { conservarCambiosSinGuardar } from '../cambios-sin-guardar';

@Component({
    selector: 'app-paso-info-general',
    templateUrl: './paso-info-general.component.html',
    styleUrls: ['./paso-info-general.component.css'],
    standalone: false
})
export class PasoInfoGeneralComponent implements OnInit {
  /**
   * Controles que se muestran con app-searchable-select. Ese selector deshabilita el
   * control cuando la lista tiene una sola opción (por ejemplo, la unidad ejecutora de
   * un usuario con una sola unidad permitida) y `formInfoGeneral.value` omite los
   * controles deshabilitados, así que estos se leen con getRawValue(). Los demás
   * siguen saliendo de `.value`: los que no aplican se deshabilitan a propósito.
   */
  private static readonly CONTROLES_SELECTOR = [
    'unidadEjecutoraId',
    'vigenciaId',
    'tipoCompromisoId',
    'tipoContratoId',
    'modalidadSeleccionId',
    'regimenContratacionId',
    'tipologiaEspecificaId',
  ] as const;

  contratoGeneral = input<ContratoGeneral>();
  viewMode = input<boolean>(false);
  stepCompleted = output<boolean>();
  nextStep = output<void>();
  tipoCompromisoChange = output<string>();
  aplicaPolizaChange = output<string>();
  unidadEjecutoraChange = output<number | null>();
  contratoGuardado = output<number>();

  roles: string[] = [];
  showContratoFields = false;
  showConvenioFields = false;
  loadedData = signal<boolean>(false);
  guardando = signal<boolean>(false);
  maxDate: Date = new Date();

  private initialFormValue: any;
  /** Contrato cuyos datos muestra el formulario. */
  private contratoMostradoId: number | null = null;
  formSaved: boolean = false;

  get estimacionTermino(): string {
    const fechaVal = this.formInfoGeneral?.get('fechaSuscripcionEstudios')?.value;
    const plazoVal = this.formInfoGeneral?.get('plazoEjecucion')?.value;
    const unidadId = this.formInfoGeneral?.get('unidadEjecucionId')?.value;

    const plazo = parseInt(plazoVal as any, 10);
    if (!fechaVal || isNaN(plazo) || plazo <= 0 || !unidadId) {
      return 'Pendiente de cálculo';
    }

    const fechaBase = new Date(fechaVal);
    if (isNaN(fechaBase.getTime())) {
      return 'Pendiente de cálculo';
    }

    const unidad = this.unidadesEjecucion.find((u) => u.Id === unidadId);
    const nombreUnidad = (unidad?.Nombre || '').toUpperCase();

    if (nombreUnidad.includes('MES')) {
      fechaBase.setMonth(fechaBase.getMonth() + plazo);
    } else if (nombreUnidad.includes('DÍA') || nombreUnidad.includes('DIA')) {
      fechaBase.setDate(fechaBase.getDate() + plazo);
    } else if (nombreUnidad.includes('AÑO') || nombreUnidad.includes('ANO')) {
      fechaBase.setFullYear(fechaBase.getFullYear() + plazo);
    } else {
      fechaBase.setMonth(fechaBase.getMonth() + plazo);
    }

    const meses = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    return `${fechaBase.getDate()} ${meses[fechaBase.getMonth()]} ${fechaBase.getFullYear()}`;
  }

  private readonly alertService = inject(AlertService);
  private readonly fb = inject(FormBuilder);
  private readonly rolService = inject(RolService);
  private readonly parametrosService = inject(ParametrosService);
  private readonly contratoGeneralCrudService = inject(ContratoGeneralCrudService);
  private readonly contratoGeneralMidService = inject(ContratoGeneralMidService);
  private readonly vigenciaService = inject(VigenciaService);
  private readonly cdRef = inject(ChangeDetectorRef);
  private readonly userService = inject(UserService);
  private readonly unidadesPermitidasService = inject(UnidadesPermitidasService);
  private readonly polizasService = inject(PolizasService);

  formInfoGeneral = this.fb.group({
    unidadEjecutoraId: [null as number | null, Validators.required],
    vigenciaId: [null as number | null, Validators.required],
    tipoCompromisoId: [null as number | null, Validators.required],
    tipoContratoId: [null as number | null, Validators.required],
    perfilContratistaId: [null as number | null],
    fechaSuscripcionEstudios: [''],
    aplicaPoliza: [''],
    vigenciaConvenio: [''],
    convenio: [''],
    nombreConvenio: [''],
    modalidadSeleccionId: [null as number | null, Validators.required],
    tipologiaEspecificaId: [null as number | null, Validators.required],
    regimenContratacionId: [null as number | null, Validators.required],
    procedimientoId: [null as number | null],
    plazoEjecucion: [null as number | null, [Validators.required, Validators.pattern('^[0-9]*$')]],
    unidadEjecucionId: [null as number | null, Validators.required],
  });

  //Parametros (Opciones)
  tiposCompromisos: ParametroResponse[] = [];
  tiposContratos: ParametroResponse[] = [];
  private tiposContratoCatalogoCargado = false;
  modalidadesSeleccion: ParametroResponse[] = [];
  tipologiasEspecificas: ParametroResponse[] = [];
  regimenesContratacion: ParametroResponse[] = [];
  private regimenesCatalogo: ParametroResponse[] = [];
  procedimientos: ParametroResponse[] = [];
  private procedimientoOtrosId: number | null = null;
  unidadesEjecucion: ParametroResponse[] = [];
  // orden-contrato
  perfilesContratista: ParametroResponse[] = [];

  unidadesEjecutoras: SimpleItem[] = [];
  unidadesEjecutorasParametros: ParametroResponse[] = [];
  /** Contrato nuevo y el usuario no tiene unidad autorizada: no puede registrar. */
  sinUnidadPermitida = false;
  readonly mensajeSinUnidad = MENSAJE_SIN_UNIDAD_PERMITIDA;
  vigenciasContrato: ParametroResponse[] = [];

  tiposParametrosRequeridos = [
    environment.UNIDAD_EJECUTORA_ID,
    environment.TIPO_COMPROMISO_ID,
    environment.TIPO_CONTRATO_ID,
    environment.MODALIDAD_SELECCION_ID,
    environment.TIPOLOGIA_ESPECIFICA_ID,
    environment.REGIMEN_CONTRATACION_ID,
    environment.PROCEDIMIENTO_ID,
    environment.UNIDAD_EJECUCION_ID,
    environment.PERFIL_CONTRATISTA_ID,
    environment.TIPO_ESTADO_ID,
    environment.TIPO_ESTADO_INTERNO_ID,
    environment.VIGENCIA_ID,
  ]

  aplicaPoliza: { value: string; viewValue: string }[] = [
    { value: '0', viewValue: 'No' },
    { value: '1', viewValue: 'Si' },
  ];

  // convenio
  vigenciasConvenio: ParametroResponse[] = [];
  convenios: ParametroResponse[] = [];

  // Estado inicial del contrato (C1/E1 de la máquina de estados): se resuelve antes de crearlo.
  private transicionRegistro: TransicionEstado | null = null;
  private usuarioRegistro: number | null = null;
  private rolRegistro = '';

  // #450: el tipo de contrato y la tipología dependen del campo anterior. Se limpian solo
  // cuando el usuario cambia ese campo, no al cargar un contrato guardado.
  private cargandoContrato = false;
  private tipoCompromisoAnterior: number | null = null;
  private tipoContratoAnterior: number | null = null;

  constructor() {
    effect(() => {
      const contrato = this.contratoGeneral();
      if (this.loadedData() && contrato) {
        // No se pisa lo que el usuario cambió y no ha guardado (#450, D15).
        if (!conservarCambiosSinGuardar(this.formInfoGeneral, this.contratoMostradoId, contrato.id)) {
          this.setFormData();
          this.formInfoGeneral.markAsPristine();
        }
        this.contratoMostradoId = contrato.id ?? null;
        this.guardando.set(false);
      }
    });
  }

  async ngOnInit() {
    this.roles = this.rolService.getRol();
    await this.loadInitialData();
    // Las opciones dependientes (tipo de contrato, tipología, perfil) también
    // se cargan en modo visualización para poder mostrar los valores guardados.
    await this.processRoles();
    this.setupUnidadEjecutoraChange();
    this.setuptipoCompromisoId();
    this.setuptipoContratoId();
    this.cargarOpcionesDependientes();
    if (!this.viewMode()) {
      this.setupAplicaPoliza();

      this.initialFormValue = this.formInfoGeneral.value;
      this.formInfoGeneral.valueChanges.subscribe(() => {
        this.formSaved = false;
      });
    }
    this.aplicarModoVisualizacion();
    this.formInfoGeneral.statusChanges.subscribe(() => {
      this.stepCompleted.emit(this.formInfoGeneral.valid);
    });
  }

  private setupUnidadEjecutoraChange(): void {
    this.formInfoGeneral.get('unidadEjecutoraId')?.valueChanges.subscribe((val) => {
      this.unidadEjecutoraChange.emit(val ? Number(val) : null);
    });
    const valorInicial = this.formInfoGeneral.getRawValue().unidadEjecutoraId;
    this.unidadEjecutoraChange.emit(valorInicial ? Number(valorInicial) : null);
  }

  private aplicarRegimenContratacion(regimenGuardadoId?: number | null): void {
    this.regimenesContratacion = filtrarRegimenesContratacion(
      this.regimenesCatalogo,
      regimenGuardadoId,
      this.viewMode()
    );
    if (!this.contratoGeneral()?.id && !this.viewMode() && this.regimenesContratacion.length === 1) {
      this.formInfoGeneral.patchValue(
        { regimenContratacionId: Number(this.regimenesContratacion[0].Id) },
        { emitEvent: false }
      );
    }
  }

  private setuptipoCompromisoId() {
    this.formInfoGeneral
      .get('tipoCompromisoId')
      ?.valueChanges.subscribe((id_compromiso) => {
        if (this.cambioDelUsuario(this.tipoCompromisoAnterior, id_compromiso)) {
          this.limpiarCampo('tipoContratoId');
          this.tipoContratoAnterior = null;
          this.limpiarCampo('tipologiaEspecificaId');
        }
        this.tipoCompromisoAnterior = id_compromiso ?? null;
        if (id_compromiso) {
          //Emite el evento para que el padre sepa que se seleccionó un tipo de compromiso
          this.tipoCompromisoChange.emit(id_compromiso.toString());

          this.CargartipoContratoIds(id_compromiso);
          this.showFieldsBasedOnCompromiso(id_compromiso);
          if (id_compromiso) {
            this.CargartipologiaEspecificaId(this.formInfoGeneral.get('tipoContratoId')?.value ?? null);

            const idCompromisoStr = id_compromiso.toString();
            const perfilCompromisoIdStr = environment.ORDEN_ID.toString();

            const perfilCompromisoControl =
              this.formInfoGeneral.get('aplicaPoliza');
            if (idCompromisoStr === perfilCompromisoIdStr) {
              perfilCompromisoControl?.setValidators(Validators.required);
              if (!this.viewMode()) {
                perfilCompromisoControl?.enable();
              }
            } else {
              perfilCompromisoControl?.clearValidators();
              perfilCompromisoControl?.disable();
            }
            perfilCompromisoControl?.updateValueAndValidity();

            this.cdRef.detectChanges();
          }
        }
      });
  }

  private setuptipoContratoId() {
    this.formInfoGeneral
      .get('tipoContratoId')
      ?.valueChanges.subscribe((id_contrato) => {
        if (this.cambioDelUsuario(this.tipoContratoAnterior, id_contrato)) {
          this.limpiarCampo('tipologiaEspecificaId');
        }
        this.tipoContratoAnterior = id_contrato ?? null;
        if (id_contrato) {
          this.CargartipologiaEspecificaId(id_contrato);

          const idContratoStr = id_contrato.toString();
          const tipoContratoIdIdStr = environment.CONTRATO_PSPAG_ID.toString();

          const perfilContratistaControl = this.formInfoGeneral.get(
            'perfilContratistaId'
          );
          const fechaSuscripcionControl = this.formInfoGeneral.get(
            'fechaSuscripcionEstudios'
          );

          if (idContratoStr === tipoContratoIdIdStr) {
            this.CargarPerfilContratista(id_contrato);
            perfilContratistaControl?.setValidators(Validators.required);
            fechaSuscripcionControl?.setValidators(Validators.required);
            if (!this.viewMode()) {
              perfilContratistaControl?.enable();
              fechaSuscripcionControl?.enable();
            }
          } else {
            perfilContratistaControl?.clearValidators();
            perfilContratistaControl?.disable();

            fechaSuscripcionControl?.clearValidators();
            fechaSuscripcionControl?.disable();
          }
          perfilContratistaControl?.updateValueAndValidity();

          this.cdRef.detectChanges();
        }
      });
  }

  private async loadInitialData(): Promise<void> {
    return this.parametrosService.getParametrosPorTipo(this.tiposParametrosRequeridos).then(
      (data: Record<number, ParametroResponse[]>) => {
        this.unidadesEjecutorasParametros = data[environment.UNIDAD_EJECUTORA_ID] || [];
        this.tiposCompromisos = data[environment.TIPO_COMPROMISO_ID];
        this.modalidadesSeleccion = data[environment.MODALIDAD_SELECCION_ID];
        this.regimenesCatalogo = data[environment.REGIMEN_CONTRATACION_ID] || [];
        this.procedimientos = data[environment.PROCEDIMIENTO_ID] || [];
        this.procedimientoOtrosId = resolverProcedimientoOtrosId(this.procedimientos);
        this.aplicarRegimenContratacion(this.contratoGeneral()?.regimen_contratacion_id);
        if (!this.contratoGeneral()?.id && !this.viewMode() && this.procedimientoOtrosId !== null) {
          this.formInfoGeneral.patchValue(
            { procedimientoId: this.procedimientoOtrosId },
            { emitEvent: false }
          );
        }
        this.unidadesEjecucion = data[environment.UNIDAD_EJECUCION_ID];
        this.vigenciasContrato = (data[environment.VIGENCIA_ID] || []).sort(
          (a, b) => Number(b.Nombre) - Number(a.Nombre)
        );
        this.preseleccionarVigenciaActual();
        this.loadedData.set(true);
        this.cdRef.detectChanges();
      })
      .catch((err) => this.handleError(err));
  }

  private preseleccionarVigenciaActual(): void {
    if (this.contratoGeneral()?.id || this.formInfoGeneral.get('vigenciaId')?.value) {
      return;
    }
    const anioActual = String(new Date().getFullYear());
    const vigenciaActual = this.vigenciasContrato.find(
      (v) => String(v.Nombre) === anioActual
    );
    if (vigenciaActual) {
      this.formInfoGeneral.patchValue({ vigenciaId: Number(vigenciaActual.Id) });
    }
  }

  private obtenerNombreUnidadEjecutora(id: number, fallback: string): string {
    const param = this.unidadesEjecutorasParametros?.find((p) => Number(p.Id) === id);
    return param?.Nombre || fallback;
  }

  /** Catálogo de unidades de Parámetros; si no llega, Rectoría e IDEXUD. */
  private catalogoUnidades(): SimpleItem[] {
    if (this.unidadesEjecutorasParametros?.length > 0) {
      return this.unidadesEjecutorasParametros.map((p) => ({
        Id: Number(p.Id),
        Nombre: p.Nombre,
      }));
    }
    return [
      {
        Id: environment.UNIDADES_EJECUTORAS.RECTORIA,
        Nombre: this.obtenerNombreUnidadEjecutora(environment.UNIDADES_EJECUTORAS.RECTORIA, 'Rectoría'),
      },
      {
        Id: environment.UNIDADES_EJECUTORAS.IDEXUD,
        Nombre: this.obtenerNombreUnidadEjecutora(environment.UNIDADES_EJECUTORAS.IDEXUD, 'IDEXUD'),
      },
    ];
  }

  /**
   * Solo se ofrecen las unidades permitidas (UnidadesPermitidasService). La unidad
   * que llega del modal (history.state) se preselecciona solo si está permitida.
   * Un contrato existente conserva su unidad en la lista para poder mostrarla.
   */
  private async processRoles(): Promise<void> {
    const catalogo = this.catalogoUnidades();
    this.unidadesEjecutoras = await this.unidadesPermitidasService.filtrar(catalogo, (u) => u.Id);
    this.incluirUnidadGuardada(this.contratoGeneral()?.unidad_ejecutora_id);

    if (this.contratoGeneral()?.id || this.viewMode()) {
      return;
    }

    this.sinUnidadPermitida = this.unidadesEjecutoras.length === 0;
    if (this.sinUnidadPermitida) {
      this.formInfoGeneral.patchValue({ unidadEjecutoraId: null });
      return;
    }

    const ueIdNavegacion = Number(history.state?.unidadEjecutoraId);
    if (ueIdNavegacion && this.unidadesEjecutoras.some((u) => u.Id === ueIdNavegacion)) {
      this.formInfoGeneral.patchValue({ unidadEjecutoraId: ueIdNavegacion });
    } else if (this.unidadesEjecutoras.length === 1) {
      this.formInfoGeneral.patchValue({ unidadEjecutoraId: this.unidadesEjecutoras[0].Id });
    }
  }

  /** Agrega a la lista la unidad guardada en el contrato si no está entre las permitidas. */
  private incluirUnidadGuardada(unidadId: number | null | undefined): void {
    const id = Number(unidadId);
    if (!id || this.unidadesEjecutoras.some((u) => u.Id === id)) {
      return;
    }
    const unidad = this.catalogoUnidades().find((u) => u.Id === id);
    if (unidad) {
      this.unidadesEjecutoras = [...this.unidadesEjecutoras, unidad];
    }
  }

  setupAplicaPoliza() {
    this.formInfoGeneral
      .get('aplicaPoliza')
      ?.valueChanges.subscribe((value) => {
        if (value) {
          this.aplicaPolizaChange.emit(value.toString());
        }
      });
  }

  //Especificos
  showFieldsBasedOnCompromiso(id_compromiso: number) {

    this.showContratoFields =
      id_compromiso === environment.CONTRATO_ID ||
      id_compromiso === environment.ORDEN_ID;
    this.showConvenioFields = id_compromiso === environment.CONVENIO_ID;

    const convenioFields = ['vigenciaConvenio', 'convenio', 'nombreConvenio'];

    [
      ...convenioFields,
      'perfilContratistaId',
      'aplicaPoliza',
      'fechaSuscripcionEstudios',
    ].forEach((field) => {
      const control = this.formInfoGeneral.get(field);
      if (control) {
        control.reset();
        if (this.showConvenioFields && convenioFields.includes(field)) {
          control.setValidators(Validators.required);
          if (!this.viewMode()) {
            control.enable();
          }
        } else {
          control.clearValidators();
          control.disable();
        }
        control.updateValueAndValidity();
      }
    });

    this.cdRef.detectChanges();
  }

  /** El valor cambió por acción del usuario (no al cargar un contrato guardado ni en vista). */
  private cambioDelUsuario(anterior: number | null, nuevo: number | null): boolean {
    return !this.cargandoContrato && !this.viewMode() && Number(anterior ?? 0) !== Number(nuevo ?? 0);
  }

  private limpiarCampo(campo: 'tipoContratoId' | 'tipologiaEspecificaId'): void {
    this.formInfoGeneral.get(campo)?.setValue(null, { emitEvent: false });
  }

  CargartipoContratoIds(id_compromiso: number) {
    const catalogo = this.parametrosService.getParametroPorPadreIdyTipoId(
      id_compromiso,
      environment.TIPO_CONTRATO_ID,
    );
    this.tiposContratoCatalogoCargado = catalogo.length > 0;
    this.tiposContratos = filtrarTiposContrato(
      catalogo,
      this.contratoGeneral()?.tipo_contrato_id,
      this.viewMode()
    );
    this.limpiarTipoContratoNoPermitido();
  }

  private limpiarTipoContratoNoPermitido(): void {
    if (!this.viewMode() && this.tiposContratoCatalogoCargado) {
      const actual = Number(this.formInfoGeneral.get('tipoContratoId')?.value);
      if (actual && !this.tiposContratos.some((t) => Number(t.Id) === actual)) {
        this.formInfoGeneral.get('tipoContratoId')?.setValue(null, { emitEvent: false });
      }
    }
  }

  CargartipologiaEspecificaId(id_contrato: number | null) {
    if (!id_contrato) {
      this.tipologiasEspecificas = [];
      return;
    }
    const esOrden = Number(this.formInfoGeneral.get('tipoCompromisoId')?.value) === environment.ORDEN_ID;
    const padres = esOrden
      ? this.parametrosService
          .getParametroPorPadreIdyTipoId(environment.CONTRATO_ID, environment.TIPO_CONTRATO_ID)
          .map((tipo) => Number(tipo.Id))
      : [Number(id_contrato)];
    const vistas = new Set<number>();
    this.tipologiasEspecificas = padres
      .flatMap((padre) =>
        this.parametrosService.getParametroPorPadreIdyTipoId(padre, environment.TIPOLOGIA_ESPECIFICA_ID)
      )
      .filter((tipologia) => {
        const id = Number(tipologia.Id);
        if (vistas.has(id)) return false;
        vistas.add(id);
        return true;
      });
  }

  /** Recarga las opciones que dependen de valores ya asignados en el formulario. */
  private cargarOpcionesDependientes(): void {
    const { tipoCompromisoId, tipoContratoId } = this.formInfoGeneral.getRawValue();
    if (tipoCompromisoId) {
      this.CargartipoContratoIds(tipoCompromisoId);
    }
    this.CargartipologiaEspecificaId(tipoContratoId ?? null);
    if (Number(tipoContratoId) === environment.CONTRATO_PSPAG_ID) {
      this.CargarPerfilContratista(environment.CONTRATO_PSPAG_ID);
    }
  }

  CargarPerfilContratista(id_contrato: number) {
    if (id_contrato === environment.CONTRATO_PSPAG_ID) {
      this.perfilesContratista = this.parametrosService.getParametroPorPadreIdyTipoId(
        id_contrato,
        environment.PERFIL_CONTRATISTA_ID
      );
    }
  }

  // Método para manejar la entrada de solo números
  validateOnlyNumbers(event: KeyboardEvent) {
    const allowedKeys = [
      'Backspace',
      'Tab',
      'End',
      'Home',
      'ArrowLeft',
      'ArrowRight',
      'Delete',
    ];
    const pattern = /^[0-9]$/;

    if (!allowedKeys.includes(event.key) && !pattern.test(event.key)) {
      event.preventDefault();
    }
  }

  setFormData() {
    const data = this.contratoGeneral();
    if (!data) return;

    this.incluirUnidadGuardada(data.unidad_ejecutora_id);
    this.aplicarRegimenContratacion(data.regimen_contratacion_id);
    const regimenPermitido =
      !this.viewMode() &&
      this.regimenesCatalogo.length > 0 &&
      data.regimen_contratacion_id != null &&
      !this.regimenesContratacion.some((r) => Number(r.Id) === Number(data.regimen_contratacion_id))
        ? (this.regimenesContratacion.length === 1
            ? Number(this.regimenesContratacion[0].Id)
            : null)
        : (data.regimen_contratacion_id ??
          (this.regimenesContratacion.length === 1
            ? Number(this.regimenesContratacion[0].Id)
            : null));
    const formData = {
      unidadEjecutoraId: data.unidad_ejecutora_id,
      vigenciaId: data.vigencia_id ?? null,
      tipoCompromisoId: data.tipo_compromiso_id,
      tipoContratoId: data.tipo_contrato_id,
      perfilContratistaId: data.perfil_contratista_id,
      fechaSuscripcionEstudios: desdeFechaCrud(data.fecha_suscripcion_estudio),
      aplicaPoliza: data.aplica_poliza === true ? '1' : data.aplica_poliza === false ? '0' : '',
      modalidadSeleccionId: data.modalidad_seleccion_id,
      tipologiaEspecificaId: data.tipologia_especifica_id,
      regimenContratacionId: regimenPermitido,
      procedimientoId: data.procedimiento_id ?? this.procedimientoOtrosId ?? null,
      plazoEjecucion: data.plazo_ejecucion,
      unidadEjecucionId: data.unidad_ejecucion_id,
    };
    this.cargandoContrato = true;
    try {
      this.formInfoGeneral.patchValue(formData);
      // Revalidar después de patchValue para que un contrato histórico con tipo no permitido no lo conserve en edición.
      this.limpiarTipoContratoNoPermitido();
    } finally {
      this.cargandoContrato = false;
    }
    this.cargarOpcionesDependientes();
    this.unidadEjecutoraChange.emit(
      data.unidad_ejecutora_id ? Number(data.unidad_ejecutora_id) : null
    );
    if (data.id) {
      this.formInfoGeneral.get('vigenciaId')?.disable({ emitEvent: false });
    }
    this.cdRef.detectChanges();
    this.aplicarModoVisualizacion();
  }

  /** En modo visualización el formulario queda en solo lectura. */
  private aplicarModoVisualizacion(): void {
    if (this.viewMode()) {
      this.formInfoGeneral.disable({ emitEvent: false });
    }
  }

  /**
   * Indica si el campo aplica al contrato. En edición se usa el estado del control;
   * en visualización todo está deshabilitado, así que se decide por los valores.
   */
  campoAplica(campo: 'perfilContratistaId' | 'aplicaPoliza' | 'fechaSuscripcionEstudios'): boolean {
    if (!this.viewMode()) {
      return !!this.formInfoGeneral.get(campo)?.enabled;
    }
    const { tipoCompromisoId, tipoContratoId } = this.formInfoGeneral.getRawValue();
    return campo === 'aplicaPoliza'
      ? tipoCompromisoId === environment.ORDEN_ID
      : tipoContratoId === environment.CONTRATO_PSPAG_ID;
  }

  private unidadNoAutorizadaEnCliente(unidadId: unknown): boolean {
    if (this.sinUnidadPermitida) return true;
    const id = Number(unidadId);
    if (!id) return true;
    const existeEnCatalogo = this.catalogoUnidades().some((u) => Number(u.Id) === id);
    return existeEnCatalogo && !this.unidadesEjecutoras.some((u) => Number(u.Id) === id);
  }

  guardarYContinuar() {
    // Hasta que llegue el contrato recargado no se sabe si el siguiente guardado es POST o PUT.
    if (this.guardando()) return;
    if (this.sinUnidadPermitida) {
      this.alertService.showErrorAlert(this.mensajeSinUnidad, 'Sin unidad ejecutora autorizada');
      return;
    }
    this.guardando.set(true);

    if (this.viewMode() || this.formInfoGeneral.invalid) {
      this.guardando.set(false);
      this.formInfoGeneral.markAllAsTouched();
      this.alertService.showAlert(
        'Por favor complete todos los campos obligatorios del paso general',
        'Formulario incompleto'
      );
      return;
    }

    const formData = this.valoresFormulario();
    const unidadNum = Number(formData.unidadEjecutoraId);
    if (this.unidadNoAutorizadaEnCliente(unidadNum)) {
      this.guardando.set(false);
      this.alertService.showErrorAlert(
        'No tiene permisos para registrar o modificar contratos en la unidad ejecutora seleccionada.',
        'Unidad ejecutora no autorizada'
      );
      return;
    }
    const unidad_ejecutora_id = String(unidadNum);

    // Un contrato existente ya tiene consecutivo: no se pide otro.
    if (this.contratoGeneral()?.id) {
      this.guardarContrato(null, parseInt(unidad_ejecutora_id, 10));
      return;
    }

    const vigenciaId = formData.vigenciaId;
    if (vigenciaId) {
      this.pedirConsecutivo(parseInt(unidad_ejecutora_id, 10), Number(vigenciaId));
    } else {
      // El contrato no se guarda sin vigencia.
      this.vigenciaService.vigenciaActualId().subscribe({
        next: (id) => {
          if (id) {
            this.formInfoGeneral.patchValue({ vigenciaId: id });
            this.pedirConsecutivo(parseInt(unidad_ejecutora_id, 10), id);
          } else {
            this.avisarSinVigencia();
          }
        },
        error: () => this.avisarSinVigencia(),
      });
    }
  }

  private avisarSinVigencia() {
    this.guardando.set(false);
    this.alertService.showErrorAlert(
      'No se encontró la vigencia del año actual en Parámetros. El contrato no se guardó.',
      'Error al consultar la vigencia'
    );
  }

  /**
   * Valida con la máquina de estados que el usuario pueda registrar contratos en la unidad
   * ejecutora (abogado(a) de esa unidad) antes de pedir el consecutivo, para no crear un
   * contrato que quede sin estado.
   */
  private async prepararRegistro(unidad_ejecutora_id: number): Promise<boolean> {
    const rol = rolEnTurno(unidad_ejecutora_id, null, await this.rolService.rolesDeSesion());
    const transicion = rol
      ? transicionActiva(unidad_ejecutora_id, null, EVENTOS.REGISTRAR, rol)
      : null;
    if (!transicion) {
      this.guardando.set(false);
      this.alertService.showErrorAlert(
        'Solo el abogado(a) de la unidad ejecutora seleccionada puede registrar contratos en ella.',
        'Registro no permitido'
      );
      return false;
    }
    this.rolRegistro = rol;
    this.transicionRegistro = transicion;
    return true;
  }

  private async identificarUsuario(): Promise<boolean> {
    const id = await this.userService.getPersonaId().catch(() => null);
    if (Number.isInteger(id) && (id as number) > 0) {
      this.usuarioRegistro = id;
      return true;
    }
    this.usuarioRegistro = null;
    this.guardando.set(false);
    this.alertService.showErrorAlert(
      'No se pudo identificar su usuario, por eso el contrato no se guardó. Cierre la sesión, vuelva a ingresar e intente de nuevo.',
      'Usuario no identificado'
    );
    return false;
  }

  private async pedirConsecutivo(unidad_ejecutora_id: number, vigenciaId: number, reintento = false) {
    if (!reintento && !(await this.prepararRegistro(unidad_ejecutora_id))) return;
    if (!reintento && !(await this.identificarUsuario())) return;
    // Obtener el consecutivo del contrato
    this.contratoGeneralMidService
      .postConsecutivo({ unidad_ejecutora_id, vigencia_id: vigenciaId })
      .subscribe({
        next: (response: ApiResponse<any>) => {
          if (response.Success && response.Status === 200) {
            this.guardarContrato(response.Data, unidad_ejecutora_id, vigenciaId, reintento);
          } else {
            this.guardando.set(false);
            this.alertService.showErrorAlert(
              'Error al generar consecutivo de contrato',
              'Por favor, intente de nuevo'
            );
          }
        },
        error: (error) => {
          console.log(error);
          this.guardando.set(false);
          this.alertService.showErrorAlert(
            'Error al generar consecutivo de contrato',
            'Por favor, intente de nuevo'
          );
        },
      });
  }

  /** Valores del formulario, incluidos los selectores deshabilitados por tener una sola opción. */
  private valoresFormulario() {
    const crudos = this.formInfoGeneral.getRawValue();
    const valores = { ...this.formInfoGeneral.value };
    for (const control of PasoInfoGeneralComponent.CONTROLES_SELECTOR) {
      valores[control] = crudos[control];
    }
    return valores;
  }

  guardarContrato(
    consecutivo: string | null,
    unidad_ejecutora_id: number,
    vigenciaId: number | null = null,
    reintento = false
  ) {
    if (this.viewMode() || this.formInfoGeneral.invalid) {
      this.guardando.set(false);
      this.formInfoGeneral.markAllAsTouched();
      return;
    }

    const formData = this.valoresFormulario();
    const unidadSeleccionada = formData.unidadEjecutoraId;

    if (this.unidadNoAutorizadaEnCliente(unidadSeleccionada)) {
      this.guardando.set(false);
      this.alertService.showErrorAlert(
        'No tiene permisos para registrar o modificar contratos en la unidad ejecutora seleccionada.',
        'Unidad ejecutora no autorizada'
      );
      return;
    }

    const formParsed = {
      tipo_compromiso_id: formData.tipoCompromisoId,
      tipo_contrato_id: formData.tipoContratoId,
      perfil_contratista_id: formData.perfilContratistaId ?? null,
      // Tipos del modelo: fecha, bool y entero; lo que no aplica va como null.
      fecha_suscripcion_estudio: formData.fechaSuscripcionEstudios
        ? aFechaCrud(formData.fechaSuscripcionEstudios)
        : null,
      aplica_poliza: formData.aplicaPoliza ? formData.aplicaPoliza === '1' : null,
      vigencia_convenio: formData.vigenciaConvenio,
      convenio: formData.convenio,
      nombre_convenio: formData.nombreConvenio,
      modalidad_seleccion_id: formData.modalidadSeleccionId,
      tipologia_especifica_id: formData.tipologiaEspecificaId,
      regimen_contratacion_id: formData.regimenContratacionId,
      procedimiento_id: formData.procedimientoId ?? this.procedimientoOtrosId ?? null,
      plazo_ejecucion: Number(formData.plazoEjecucion),
      unidad_ejecucion_id: formData.unidadEjecucionId,
      unidad_ejecutora_id: unidadSeleccionada,
    };

    const contratoId = this.contratoGeneral()?.id;
    const vigenciaParaCrear = vigenciaId ?? (Number(formData.vigenciaId) || null);
    const saveOperation = contratoId
      ? this.contratoGeneralCrudService.put(contratoId, formParsed)
      : this.contratoGeneralCrudService.post({
          ...formParsed,
          consecutivo_elaboracion: consecutivo,
          vigencia_id: vigenciaParaCrear,
          usuario_id: this.usuarioRegistro,
          usuario_rol: this.rolRegistro,
        });

    saveOperation.subscribe({
      next: async (response: ApiResponse<any>) => {
        // El estado inicial solo se registra al crear: editar no cambia el estado del contrato.
        let errorEstado: string | null = null;
        let amparosSinDesactivar = false;
        if (!contratoId) {
          errorEstado = await this.guardarEstado(response.Data.id);
        } else if (formParsed.aplica_poliza === false) {
          amparosSinDesactivar = !(await this.desactivarAmparosSiExisten(contratoId));
        }

        if (errorEstado) {
          this.alertService.showErrorAlert(
            `El contrato se guardó (ID ${response.Data.id}), pero no se registró su estado inicial: ${errorEstado}`,
            'Estado inicial no registrado'
          );
        } else if (amparosSinDesactivar) {
          // #450: el contrato quedó sin póliza pero con amparos activos. Guardar de nuevo
          // reintenta solo con los que sigan activos, así que no duplica ni deja datos a medias.
          this.alertService.showErrorAlert(
            `El contrato se guardó (ID ${response.Data.id}), pero no se pudieron desactivar los amparos de la póliza. ` +
              'Vuelva a guardar para reintentar.',
            'Amparos sin desactivar'
          );
        } else {
          this.alertService.showSuccessAlert(
            'Los datos se guardaron correctamente. IDs: ' + response.Data.id,
            'Datos guardados'
          );
        }

        this.initialFormValue = this.formInfoGeneral.value;
        this.formSaved = true;
        // Lo guardado deja de ser un cambio pendiente: la recarga del contrato lo trae.
        this.formInfoGeneral.markAsPristine();
        this.contratoGuardado.emit(response.Data.id);
        if (amparosSinDesactivar) {
          // Se queda en el paso para reintentar.
          this.guardando.set(false);
          return;
        }
        this.nextStep.emit();
      },
      error: async (error) => {
        // 409: otro contrato tomó el mismo consecutivo (restricción única). Se pide uno
        // nuevo y se reintenta una sola vez. Ante otros errores, como el 400 genérico
        // del CRUD, no se reintenta.
        if (!contratoId && error?.status === 409 && vigenciaId) {
          if (!reintento) {
            this.pedirConsecutivo(unidad_ejecutora_id, vigenciaId, true);
            return;
          }
          this.guardando.set(false);
          this.alertService.showErrorAlert(
            'Otro contrato tomó el mismo consecutivo dos veces seguidas. El contrato no se guardó; intente de nuevo en unos segundos.',
            'Error al asignar el consecutivo'
          );
          return;
        }
        if (error?.status === 403) {
          this.guardando.set(false);
          // HttpErrorManager deja la respuesta del MID en `details`; se muestra su Message.
          this.alertService.showErrorAlert(
            motivoDelMid(error, 'No tiene permisos para operar contratos en la unidad ejecutora indicada.'),
            'Unidad ejecutora no autorizada'
          );
          return;
        }
        this.guardando.set(false);
        this.alertService.showErrorAlert(
          'Ocurrió un error al guardar los datos',
          'Error al guardar los datos'
        );
      },
    });
  }

  /** Desactiva los amparos activos del contrato. Devuelve false si alguno quedó activo. */
  private async desactivarAmparosSiExisten(contratoId: number): Promise<boolean> {
    let amparos: Array<{ id?: number }>;
    try {
      const res = await firstValueFrom(
        this.polizasService.getAmparos({
          query: `contrato_general_id.id:${contratoId},activo:true`,
          sortby: 'id',
          order: 'asc',
          limit: 0,
        })
      );
      amparos = Array.isArray(res?.Data) ? res.Data : [];
    } catch (err) {
      console.error('Error al consultar los amparos que dejaron de aplicar:', err);
      return false;
    }

    // allSettled: se esperan todos, para avisar una sola vez y después de los errores de cada petición.
    const resultados = await Promise.allSettled(
      amparos
        .filter((a): a is { id: number } => typeof a.id === 'number' && a.id > 0)
        .map((a) => firstValueFrom(this.polizasService.deleteAmparo(a.id)))
    );
    const fallidos = resultados.filter((r) => r.status === 'rejected');
    if (fallidos.length > 0) {
      console.error('Error al desactivar amparos que dejaron de aplicar:', fallidos);
      return false;
    }
    return true;
  }

  /**
   * Registra en el MID el estado inicial resuelto por la máquina de estados. Devuelve el motivo
   * si no se pudo registrar, o `null`.
   */
  private async guardarEstado(contratoId: number): Promise<string | null> {
    const transicion = this.transicionRegistro;
    if (!transicion) return 'no se resolvió la transición de registro';

    const usuarioId = this.usuarioRegistro;
    if (!usuarioId) return 'no se identificó el usuario';
    try {
      await firstValueFrom(
        this.contratoGeneralMidService.postEstadoContrato(contratoId, {
          usuario_id: usuarioId,
          usuario_rol: this.rolRegistro,
          estado_parametro_id: transicion.estadoGeneral,
          estado_interno_parametro_id: transicion.destino,
        })
      );
      return null;
    } catch (error) {
      return motivoDelMid(error, 'error al registrar el estado');
    }
  }

  async onInView(inView: boolean) {
    if (inView) {
      //this.loadSavedData();
    } else {
      console.log('Step Info General - out of view');
    }
  }

  private async handleError(error: any): Promise<void> {
    this.alertService.showErrorAlert(
      'Ocurrió un error al cargar los datos iniciales',
      'Error al cargar los datos iniciales'
    );
  }
}
