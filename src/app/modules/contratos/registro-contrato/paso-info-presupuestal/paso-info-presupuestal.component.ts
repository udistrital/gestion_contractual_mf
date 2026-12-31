import {
  ChangeDetectorRef,
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { defer, finalize, firstValueFrom, Subject } from 'rxjs';
import { takeUntil, distinctUntilChanged } from 'rxjs/operators';
import { CdpsService } from 'src/app/services/cdps.service';
import { ParametrosService } from 'src/app/services/parametros.service';
import { VigenciaService } from 'src/app/services/vigencia.service';
import { environment } from 'src/environments/environment';
import { aFechaCrud } from 'src/app/utils/fechas-crud';
import { ContratoGeneralCrudService } from 'src/app/services/contrato-general-crud.service';
import { ApiResponse, CDP, CDPContratoCRUD, CDPData, CDPItem, ContratoGeneral, OrdenadorContratoData, ParametroResponse } from 'src/app/types/types';
import { OrdenadoresSupervisoresContratacionMidService } from 'src/app/services/ordenadores-supervisores-contratacion-mid.service';
import { cdpConstructorTabla, numeroALetras } from './paso-info-presupuestal.utilidades';
import { AlertService } from 'src/app/services/alert.service';
import {
  filtrarMonedas,
  filtrarOrigenesRecursos,
  filtrarOrigenPresupuestoPorUnidad,
  filtrarTiposGasto,
  resolverTemaGastoDefectoId,
} from '../selectores-registro.utils';

/** true si `estadocdp` es VIGENTE, sin distinguir mayúsculas ni espacios. */
export function esCdpVigente(cdp: { estadocdp?: string | null }): boolean {
  return String(cdp?.estadocdp ?? '').trim().toUpperCase() === 'VIGENTE';
}

@Component({
    selector: 'app-paso-info-presupuestal',
    templateUrl: './paso-info-presupuestal.component.html',
    styleUrls: ['./paso-info-presupuestal.component.css'],
    standalone: false
})
export class PasoInfoPresupuestalComponent implements OnInit, OnDestroy {
  /** #450: true mientras guarda; bloquea el botón y evita un segundo envío (Enter ×2, servicio lento). */
  guardando = signal<boolean>(false);
  stepCompleted = output<boolean>();
  nextStep = output<void>();
  prevStep = output<void>();
  cdpGuardado = output<CDP[]>();
  contratoGuardado = output<void>();

  unidadEjecutora: string = '01'; //Valor que debe ser obtenido de algún flujo superior.
  contratoGeneral = input<ContratoGeneral>();
  unidadEjecutoraId = input<number | null>(null);
  viewMode = input<boolean>(false);

  form = this._formBuilder.group({
    vigencia: [''],
    cdp: [''],
    valorAcumulado: [{ value: 0, disabled: true }],
    tipoMoneda: [null as number | null, Validators.required],
    valorContrato: ['', Validators.required],
    ordenadorGasto: [null as number | null, Validators.required],
    nombreOrdenador: [{ value: '', disabled: true }, [Validators.required]],
    tipoGasto: [null as number | null, Validators.required],
    origenRecurso: [null as number | null, Validators.required],
    origenPresupuesto: [null as number | null, Validators.required],
    temaGasto: [null as number | null, Validators.required],
    monedaExtranjera: [0, Validators.required],
    tasaCambio: [0],
    formaPago: ['', Validators.required],
  });

  /** CDP de la tabla ya guardados en el CRUD para este contrato. */
  get cdpsAsociados(): CDP[] {
    return this.selectedCDP.filter((cdp) => this.estaAsociado(cdp));
  }

  get valorTotalAcumulado(): number {
    return this.cdpsAsociados.reduce((sum, row) => {
      const valor =
        row.valor_a_tomar !== undefined && row.valor_a_tomar !== null && row.valor_a_tomar !== ''
          ? this.parseNumero(row.valor_a_tomar)
          : this.parseNumero(row.valor_contratacion);
      return sum + valor;
    }, 0);
  }

  get valorContratoNum(): number {
    const val = this.form.get('valorContrato')?.value;
    return this.parseNumero(val);
  }

  get porcentajeCobertura(): string {
    const estimado = this.valorContratoNum;
    if (estimado <= 0) return '100.0';
    const porcentaje = (this.valorTotalAcumulado / estimado) * 100;
    return porcentaje.toFixed(1);
  }

  get coberturaSuficiente(): boolean {
    return this.valorTotalAcumulado >= this.valorContratoNum;
  }

  get valorEnLetras(): string {
    return numeroALetras(this.valorContratoNum);
  }

  monedas: ParametroResponse[] = [];
  gastos: ParametroResponse[] = [];
  origen_recursos: ParametroResponse[] = [];
  origen_presupuestos: ParametroResponse[] = [];
  tema_gasto: ParametroResponse[] = [];

  private monedasCatalogo: ParametroResponse[] = [];
  private gastosCatalogo: ParametroResponse[] = [];
  private origenRecursosCatalogo: ParametroResponse[] = [];
  private origenPresupuestosCatalogo: ParametroResponse[] = [];
  private temaGastoCatalogo: ParametroResponse[] = [];

  tiposParametrosRequeridos = [
    environment.TIPO_MONEDA,
    environment.TIPO_GASTO_ID,
    environment.ORIGEN_RECURSOS_ID,
    environment.ORIGEN_PRESUPUESTO_ID,
    environment.TEMA_GASTO_ID,
  ]

  showCambioMonedaFields = false;

  vigencias: { value: string; viewValue: string }[] = [];
  cdpsSinResultados = false;
  errorCdps = false;
  private readonly vigenciaService = inject(VigenciaService);

  cdps: CDPItem[] = [];

  selectedCDP: CDP[] = []; // Lista de CDPs seleccionados (Tabla)
  cdpsContrato: CDPContratoCRUD[] = []; // Lista de CDPs asociados al contrato general

  private destroy$ = new Subject<void>();

  isLoading = false;

  ordenadores: any[] = [];
  nombreOrdenador: any[] = [];

  cdpConstructorTabla: any;
  tablaCdpColumnas: any;

  documentoIdentidadOrdenador: string | null = null;
  cargoIdOrdenador: number | null = null;
  idSicapitalOrdenador: number | null = null;
  ordenadorGastoId: number | null = null;
  ordenadorArgoId: number | null = null;
  private nombreOrdenadorGuardado: string | null = null;
  ordenadorCambio = false;
  ordenadorPorCargoLegado = false;
  ordenadorVigente: { id: number; nombre: string } | null = null;
  private secuenciaOrdenador = 0;
  private rolesListos: Promise<boolean> = Promise.resolve(false);
  loadedData = signal<boolean>(false);
  private contratoCargadoId: number = 0;
  private cargandoPresupuestal: boolean = false;

  constructor(
    private _formBuilder: FormBuilder,
    private alertService: AlertService,
    private parametrosService: ParametrosService,
    private cdRef: ChangeDetectorRef,
    private cdpsService: CdpsService,
    private contratoGeneralCrudService: ContratoGeneralCrudService,
    private ordenadoresSupervisoresMidService: OrdenadoresSupervisoresContratacionMidService,
  ) {
    effect(() => {
      const contrato = this.contratoGeneral();
      // Registrar unidadEjecutoraId como dependencia del efecto para re-filtrar origen de presupuesto
      this.unidadEjecutoraId();
      if (this.loadedData()) {
        this.aplicarFiltrosYDefectosCatalogos();
        if (contrato?.id) {
          this.loadSavedData();
        }
      }
    });
  }

  ngOnInit() {
    this.cargarVigencias();
    this.cargarCDPs();
    this.setupVigenciaListener();
    this.setupCdpListener();
    this.rolesListos = this.CargarRolOrdenadores().catch(() => false);
    this.loadInitialData();

    this.form.get('tipoMoneda')?.valueChanges.subscribe((id_moneda) => {
      if (id_moneda) {
        this.CambioMoneda(id_moneda);
      }
    });

    this.form.get('ordenadorGasto')?.valueChanges.subscribe((rol) => {
      // La carga del contrato fija el cargo con emitEvent: false.
      this.secuenciaOrdenador++;
      this.ordenadorArgoId = null;
      this.nombreOrdenadorGuardado = null;
      this.ordenadorCambio = false;
      this.ordenadorPorCargoLegado = false;
      this.ordenadorVigente = null;
      if (rol) {
        this.CargarOrdenadorActuales(Number(rol));
      }
    });

    this.form.statusChanges.subscribe(() => {
      this.stepCompleted.emit(this.form.valid);
    });
    this.aplicarModoVisualizacion();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private async loadInitialData(): Promise<void> {
    return this.parametrosService.getParametrosPorTipo(this.tiposParametrosRequeridos).then(
      (data: Record<number, ParametroResponse[]>) => {
        this.monedasCatalogo = data[environment.TIPO_MONEDA] || [];
        this.gastosCatalogo = data[environment.TIPO_GASTO_ID] || [];
        this.origenRecursosCatalogo = data[environment.ORIGEN_RECURSOS_ID] || [];
        this.origenPresupuestosCatalogo = data[environment.ORIGEN_PRESUPUESTO_ID] || [];
        this.temaGastoCatalogo = data[environment.TEMA_GASTO_ID] || [];
        this.aplicarFiltrosYDefectosCatalogos();
        this.loadedData.set(true);
        this.cdRef.detectChanges();
      }).catch((error: any) => {
        this.handleError(error);
      }
    );
  }

  private aplicarFiltrosYDefectosCatalogos(): void {
    const contrato = this.contratoGeneral();
    const ueId = Number(this.unidadEjecutoraId() ?? contrato?.unidad_ejecutora_id) || null;
    const soloLectura = this.viewMode();

    this.monedas = filtrarMonedas(this.monedasCatalogo, contrato?.tipo_moneda_id, soloLectura);
    this.gastos = filtrarTiposGasto(this.gastosCatalogo, contrato?.tipo_gasto_id, soloLectura);
    this.origen_recursos = filtrarOrigenesRecursos(
      this.origenRecursosCatalogo,
      contrato?.origen_recursos_id,
      soloLectura
    );
    this.origen_presupuestos = filtrarOrigenPresupuestoPorUnidad(
      this.origenPresupuestosCatalogo,
      ueId,
      contrato?.origen_presupuesto_id,
      soloLectura
    );
    this.tema_gasto = this.temaGastoCatalogo;

    if (!soloLectura) {
      const actual = this.form.getRawValue();
      const validarControl = (
        controlName: 'tipoMoneda' | 'tipoGasto' | 'origenRecurso',
        filtrados: ParametroResponse[],
        catalogoRaw: ParametroResponse[]
      ) => {
        const valor = actual[controlName];
        const validado = this.validarEnCatalogo(valor, filtrados, catalogoRaw);
        if (valor != null && validado === null) {
          this.form.get(controlName)?.setValue(null);
        }
      };

      validarControl('tipoMoneda', this.monedas, this.monedasCatalogo);
      validarControl('tipoGasto', this.gastos, this.gastosCatalogo);
      validarControl('origenRecurso', this.origen_recursos, this.origenRecursosCatalogo);

      const origenCtrl = this.form.get('origenPresupuesto');
      if (this.origen_presupuestos.length === 1) {
        const unicoId = Number(this.origen_presupuestos[0].Id);
        if (Number(actual.origenPresupuesto) !== unicoId) {
          origenCtrl?.setValue(unicoId);
        }
      } else if (this.origen_presupuestos.length > 1) {
        const actualOrigen = Number(actual.origenPresupuesto);
        if (actualOrigen && !this.origen_presupuestos.some((p) => Number(p.Id) === actualOrigen)) {
          origenCtrl?.setValue(null);
        }
      } else if (this.origenPresupuestosCatalogo.length > 0 && actual.origenPresupuesto != null) {
        origenCtrl?.setValue(null);
      }

      if (!contrato?.tema_gasto_inversion_id && !actual.temaGasto) {
        const defectoTema = resolverTemaGastoDefectoId(this.tema_gasto);
        if (defectoTema !== null) {
          this.form.get('temaGasto')?.setValue(defectoTema);
        }
      }
    }
    this.cdRef.detectChanges();
  }

  /**
   * En edición descarta un ID guardado que ya no existe en el catálogo filtrado.
   * En visualización o si el catálogo aún no tiene registros, conserva el valor.
   */
  private validarEnCatalogo(
    id: number | null | undefined,
    filtrados: ParametroResponse[],
    catalogoRaw: ParametroResponse[]
  ): number | null {
    if (id == null) {
      return null;
    }
    if (this.viewMode() || catalogoRaw.length === 0) {
      return Number(id);
    }
    return filtrados.some((p) => Number(p.Id) === Number(id)) ? Number(id) : null;
  }

  private loadSavedData(): void {
    try {
      const contratoGeneral = this.contratoGeneral();
      if (!contratoGeneral?.id || this.contratoCargadoId === contratoGeneral.id || this.cargandoPresupuestal) return;

      this.contratoCargadoId = contratoGeneral.id;
      this.cargandoPresupuestal = true;
      const actual = this.form.getRawValue();
      const origenGuardado = this.validarEnCatalogo(
        contratoGeneral.origen_presupuesto_id,
        this.origen_presupuestos,
        this.origenPresupuestosCatalogo
      );
      const origenActual = this.validarEnCatalogo(
        actual.origenPresupuesto,
        this.origen_presupuestos,
        this.origenPresupuestosCatalogo
      );
      const formValues = {
        tipoGasto:
          this.validarEnCatalogo(contratoGeneral.tipo_gasto_id, this.gastos, this.gastosCatalogo) ??
          this.validarEnCatalogo(actual.tipoGasto, this.gastos, this.gastosCatalogo),
        origenPresupuesto:
          origenGuardado ??
          origenActual ??
          (this.origen_presupuestos.length === 1 ? Number(this.origen_presupuestos[0].Id) : null),
        temaGasto:
          contratoGeneral.tema_gasto_inversion_id ??
          actual.temaGasto ??
          resolverTemaGastoDefectoId(this.tema_gasto),
        tipoMoneda:
          this.validarEnCatalogo(contratoGeneral.tipo_moneda_id, this.monedas, this.monedasCatalogo) ??
          this.validarEnCatalogo(actual.tipoMoneda, this.monedas, this.monedasCatalogo),
        valorContrato:
          contratoGeneral.valor_pesos != null
            ? String(contratoGeneral.valor_pesos)
            : (actual.valorContrato || ''),
        origenRecurso:
          this.validarEnCatalogo(
            contratoGeneral.origen_recursos_id,
            this.origen_recursos,
            this.origenRecursosCatalogo
          ) ??
          this.validarEnCatalogo(
            actual.origenRecurso,
            this.origen_recursos,
            this.origenRecursosCatalogo
          ),
        formaPago: contratoGeneral.modo_pago ?? actual.formaPago ?? '',
      };

        this.contratoGeneralCrudService
          .getOrdenadores(this.consultaOrdenador(contratoGeneral.id as number))
          .subscribe({
            next: (response: any) => {
              const data = response?.Data?.[0];
              if (data && data.ordenador_argo_id) {
                this.cargarOrdenadorGuardado(data);
              }
            },
            error: () => {
              console.log('No se pudo cargar ordenador guardado.');
            },
          });

        this.form.patchValue(formValues);
        // Después de la moneda: al cambiarla, CambioMoneda limpia estos dos campos.
        if (formValues.tipoMoneda != null && !this.esPesos(formValues.tipoMoneda)) {
          this.form.patchValue({
            monedaExtranjera: this.numeroOActual(contratoGeneral.valor_contrato_me, actual.monedaExtranjera),
            tasaCambio: this.numeroOActual(contratoGeneral.valor_tasa_cambio, actual.tasaCambio),
          });
        }
        this.cdRef.detectChanges();

        this.cargarCDPsContrato(contratoGeneral.id);
    } catch (error) {
      console.error('Error loading saved data:', error);
    }
    this.aplicarModoVisualizacion();
  }

  private setOrdenadorGuardado() {
    if (this.ordenadorGastoId == null) return;
    this.form.get('ordenadorGasto')?.setValue(this.ordenadorGastoId, { emitEvent: false });
    if (this.nombreOrdenadorGuardado) {
      this.form.get('nombreOrdenador')?.setValue(this.nombreOrdenadorGuardado);
    }
  }

  private async cargarOrdenadorGuardado(fila: { ordenador_argo_id?: number | null; fecha_creacion?: string }): Promise<void> {
    const secuencia = ++this.secuenciaOrdenador;
    const valor = Number(fila.ordenador_argo_id);
    const [ordenador, rolesCargados] = await Promise.all([
      Promise.resolve()
        .then(() => firstValueFrom(this.ordenadoresSupervisoresMidService.getOrdenadorPorId(valor)))
        .then((r: any) => (r?.Data && !Array.isArray(r.Data) ? r.Data : r?.Data?.[0]) ?? null)
        .catch(() => null),
      this.rolesListos,
    ]);
    if (secuencia !== this.secuenciaOrdenador) return;
    const dia = (fecha: unknown) => String(fecha ?? '').slice(0, 10);
    const registradoEl = dia(fila.fecha_creacion);
    const vigenteAlRegistrar =
      ordenador?.rol_id != null &&
      !!registradoEl &&
      dia(ordenador.fecha_inicio) <= registradoEl &&
      registradoEl <= (dia(ordenador.fecha_fin) || '9999-12-31');
    const esCargo = this.ordenadores.some((o) => Number(o.Id) === valor);
    const esOrdenador = ordenador?.rol_id != null && (vigenteAlRegistrar || (rolesCargados && !esCargo));
    if (!esOrdenador && !esCargo) return;
    const cargo = esOrdenador ? Number(ordenador.rol_id) : valor;

    this.ordenadorGastoId = cargo;
    this.ordenadorArgoId = esOrdenador ? valor : null;
    this.nombreOrdenadorGuardado = esOrdenador ? (ordenador?.nombre_ordenador ?? null) : null;
    this.ordenadorCambio = false;
    this.ordenadorPorCargoLegado = !esOrdenador;
    this.ordenadorVigente = null;
    this.setOrdenadorGuardado();

    if (!esOrdenador) {
      await this.usarOrdenadorVigente(cargo, secuencia);
    } else if (!this.viewMode()) {
      await this.avisarOrdenadorVigente(cargo, secuencia);
    }
    this.cdRef.detectChanges();
  }

  private async vigenteDelCargo(cargo: number): Promise<{ id: number; nombre: string } | null> {
    const respuesta: any = await firstValueFrom(this.ordenadoresSupervisoresMidService.getOrdenadorActuales(cargo)).catch(
      () => null
    );
    const vigente = respuesta?.Status === 200 ? respuesta?.Data?.[0] : null;
    const id = Number(vigente?.id);
    return Number.isFinite(id) && id > 0 ? { id, nombre: vigente.nombre_ordenador ?? '' } : null;
  }

  private async usarOrdenadorVigente(cargo: number, secuencia: number): Promise<void> {
    const vigente = await this.vigenteDelCargo(cargo);
    if (secuencia !== this.secuenciaOrdenador || !vigente) return;
    if (vigente.id !== this.ordenadorArgoId) {
      this.ordenadorCambio = !this.viewMode();
      this.ordenadorArgoId = vigente.id;
      this.form.get('nombreOrdenador')?.setValue(vigente.nombre);
    }
  }

  private async avisarOrdenadorVigente(cargo: number, secuencia: number): Promise<void> {
    const vigente = await this.vigenteDelCargo(cargo);
    if (secuencia !== this.secuenciaOrdenador || !vigente) return;
    this.ordenadorVigente = vigente.id !== this.ordenadorArgoId ? vigente : null;
  }

  actualizarOrdenador(): void {
    if (!this.ordenadorVigente || this.viewMode()) return;
    this.ordenadorArgoId = this.ordenadorVigente.id;
    this.form.get('nombreOrdenador')?.setValue(this.ordenadorVigente.nombre);
    this.ordenadorVigente = null;
    this.cdRef.detectChanges();
  }

  private async llaveOrdenador(rol: number | null): Promise<number | null> {
    if (this.ordenadorArgoId) return this.ordenadorArgoId;
    if (!rol) return null;
    const respuesta: any = await firstValueFrom(this.ordenadoresSupervisoresMidService.getOrdenadorActuales(rol)).catch(
      () => null
    );
    const id = Number(respuesta?.Status === 200 ? respuesta?.Data?.[0]?.id : NaN);
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  /** En modo visualización el formulario queda en solo lectura. */
  private aplicarModoVisualizacion(): void {
    if (this.viewMode()) {
      this.form.disable({ emitEvent: false });
    }
  }

  async guardarYContinuar() {
    if (!this.form.valid) {
      this.form.markAllAsTouched();
      return;
    }

    const sinAsociar = this.cdpsSinAsociar();
    if (sinAsociar.length > 0) {
      const numeros = sinAsociar.map((cdp) => cdp.numero_disponibilidad).join(', ');
      this.alertService.showErrorAlert(
        `${sinAsociar.length === 1 ? 'El CDP ' + numeros + ' no está asociado' : 'Los CDP ' + numeros + ' no están asociados'} al contrato. ` +
          'Use «Asociar CDP» para asociarlo o quítelo de la tabla antes de continuar.',
        'CDP sin asociar'
      );
      return;
    }

    try {
      this.isLoading = true;

      // Datos para la información presupuestal
      const raw = this.form.getRawValue();
      const formData = {
        tipo_gasto_id: raw.tipoGasto,
        origen_presupuesto_id: raw.origenPresupuesto,
        tema_gasto_inversion_id: raw.temaGasto,
        tipo_moneda_id: raw.tipoMoneda,
        valor_pesos: Number(raw.valorContrato),
        // En pesos van en null para que el CRUD los deje vacíos (un campo omitido no cambia).
        ...this.valoresMonedaExtranjera(raw),
        origen_recursos_id: raw.origenRecurso,
        clausula_registro_presupuestal: true,
        modo_pago: raw.formaPago,
      };

      const contratoId = this.contratoGeneral()?.id as number;

      this.ordenadorGastoId = raw.ordenadorGasto as number;
      const llaveOrdenador = await this.llaveOrdenador(this.ordenadorGastoId ? Number(this.ordenadorGastoId) : null);
      if (!llaveOrdenador) {
        this.alertService.showErrorAlert(
          'No se pudo identificar el ordenador del gasto del cargo seleccionado. Vuelva a elegir el cargo.',
          'Ordenador del gasto'
        );
        return;
      }

      // Preparar datos para el POST de OrdenadorContrato
      const ordenadorContratoData: OrdenadorContratoData = {
        ordenador_argo_id: llaveOrdenador,
        // No vienen del formulario: sin valor no se envían, un null en el PUT borra lo guardado.
        ...(this.idSicapitalOrdenador ? { ordenador_sicapital_id: Number(this.idSicapitalOrdenador) } : {}),
        ...(this.documentoIdentidadOrdenador ? { documento_identidad: this.documentoIdentidadOrdenador } : {}),
        ...(this.cargoIdOrdenador ? { cargo_id: this.cargoIdOrdenador } : {}),
        contrato_general_id: { id: contratoId },
      };

      // Un solo ordenador activo por contrato: se actualiza si ya existe.
      const ordenadores = await firstValueFrom(
        this.contratoGeneralCrudService.getOrdenadores(
          this.consultaOrdenador(contratoId)
        )
      );
      const ordenadorGuardado = ordenadores?.Data?.[0];

      const terceroId = await this.terceroDelOrdenador(llaveOrdenador, ordenadorGuardado);
      ordenadorContratoData.tercero_id = terceroId;
      await firstValueFrom(
        ordenadorGuardado?.id
          ? this.contratoGeneralCrudService.putOrdenadorContrato(
              ordenadorGuardado.id,
              ordenadorContratoData
            )
          : this.contratoGeneralCrudService.postOrdenadorContrato(
              ordenadorContratoData
            )
      );

      // Actualizar en el backend la información presupuestal
      await firstValueFrom(
        this.contratoGeneralCrudService.put(contratoId, formData)
      );
      this.ordenadorArgoId = llaveOrdenador;
      this.ordenadorCambio = false;
      this.ordenadorPorCargoLegado = false;

      await this.actualizarValoresATomar();

      this.alertService.showSuccessAlert(
        terceroId
          ? 'La información presupuestal se ha guardado correctamente'
          : 'La información presupuestal se ha guardado, pero no se identificó el tercero del ordenador del gasto: no podrá firmar el contrato hasta que se corrija y se guarde de nuevo',
        'Datos guardados'
      );

      this.contratoGuardado.emit();
      this.nextStep.emit();
    } catch (error) {
      console.error('Error saving data:', error);
      this.alertService.showErrorAlert(
        'Ocurrió un error al guardar la información presupuestal',
        'Error al guardar'
      );
    } finally {
      this.isLoading = false;
      this.cdRef.detectChanges();
    }
  }

  /**
   * Tercero del ordenador que queda en el contrato: define quién puede firmarlo o rechazarlo.
   * `null` si no se conoce, para no dejar el de otro ordenador.
   */
  private async terceroDelOrdenador(
    llaveOrdenador: number,
    guardado?: { ordenador_argo_id?: number | null; tercero_id?: number | null }
  ): Promise<number | null> {
    if (guardado?.tercero_id && Number(guardado.ordenador_argo_id) === llaveOrdenador) {
      return Number(guardado.tercero_id);
    }
    const respuesta: any = await firstValueFrom(
      this.ordenadoresSupervisoresMidService.getOrdenadorActuales(Number(this.ordenadorGastoId))
    ).catch(() => null);
    const actual = respuesta?.Data?.[0];
    return Number(actual?.id) === llaveOrdenador ? Number(actual.tercero_id) || null : null;
  }

  /** Ordenador activo del contrato, el más reciente primero. */
  private consultaOrdenador(contratoId: number) {
    return {
      query: `contrato_general_id.id:${contratoId},activo:true`,
      sortby: 'fecha_creacion,id',
      order: 'desc',
      limit: 1,
    };
  }

  private cargarCDPsContrato(contratoId: number) {
    this.contratoGeneralCrudService
      .getCdps({
        query: `contrato_general_id.id:${contratoId},activo:true`,
        limit: 0,
      })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.cargandoPresupuestal = false;
        })
      )
      .subscribe({
        next: async (response) => {
          if (response && response.Data) {
            this.cdpsContrato = response.Data;

            if (this.cdpsService.getLocalCDP().length > 0) {
              return;
            }

            const cdpsRecuperados = await Promise.all(
              this.cdpsContrato.map(async (cdpContrato) => {
                try {
                  const responseCDP = await firstValueFrom(
                    this.cdpsService.get(
                      `cdps?vigencia=${cdpContrato.vigencia_cdp_id}&unidad_ejecutora=${this.unidadEjecutora}&numero_disponibilidad=${cdpContrato.numero_cdp_id}`
                    )
                  );

                  return responseCDP.Status === 200 && responseCDP.Data?.length > 0
                    ? this.conValorGuardado(responseCDP.Data[0] as CDP, cdpContrato)
                    : null;
                } catch (error) {
                  console.error(
                    `Error loading CDP ${cdpContrato.numero_cdp_id}:`,
                    error
                  );
                  return null;
                }
              })
            );

            this.selectedCDP = cdpsRecuperados.filter(
              (cdp): cdp is CDP => cdp !== null
            );
            this.cdpsService.updateLocalCDP(this.selectedCDP)
            this.updateValorAcumulado();
            this.removeSelectedCDPsFromList();
          }
        },
        error: (error) => {
          console.error('Error loading CDPs:', error);
        },
      });
  }

  cargarCDPs() {
    this.cdpConstructorTabla = cdpConstructorTabla;
    this.tablaCdpColumnas = this.cdpConstructorTabla.map(
      (column: any) => column.columnDef
    );
    const localCDPs = this.cdpsService.getLocalCDP();
    if (localCDPs && localCDPs.length > 0) {
      this.selectedCDP = localCDPs.map((cdp: CDP) => {
        if (cdp.valor_a_tomar === undefined || cdp.valor_a_tomar === null) {
          cdp.valor_a_tomar = this.parseNumero(cdp.valor_contratacion);
        }
        return cdp;
      });
      this.updateValorAcumulado();
      this.removeSelectedCDPsFromList();
    }
  }

  setupVigenciaListener() {
    this.form
      .get('vigencia')
      ?.valueChanges.pipe(takeUntil(this.destroy$), distinctUntilChanged())
      .subscribe((vigencia) => {
        this.descartarCdpsSinAsociar();
        if (vigencia) {
          this.obtenerNumeroDisponibilidad(vigencia);
        }
      });
  }

  private cargarVigencias() {
    defer(() => this.vigenciaService.vigencias())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (anios) => {
          this.vigencias = anios.map((anio) => ({ value: anio, viewValue: anio }));
          this.cdRef.detectChanges();
        },
        error: (error) => console.error('Error loading vigencias:', error),
      });
  }

  estaAsociado(cdp: CDP): boolean {
    return this.cdpsContrato.some(
      (guardado) =>
        Number(guardado.numero_cdp_id) === parseInt(cdp.numero_disponibilidad, 10) &&
        (guardado.vigencia_cdp_id == null || Number(guardado.vigencia_cdp_id) === Number(cdp.vigencia))
    );
  }

  private descartarCdpsSinAsociar() {
    const asociados = this.selectedCDP.filter((cdp) => this.estaAsociado(cdp));
    if (asociados.length === this.selectedCDP.length) return;
    this.selectedCDP = asociados;
    this.cdpsService.updateLocalCDP(this.selectedCDP);
    this.updateValorAcumulado();
  }

  setupCdpListener() {
    this.form
      .get('cdp')
      ?.valueChanges.pipe(takeUntil(this.destroy$), distinctUntilChanged())
      .subscribe((cdp) => {
        const vigencia = this.form.get('vigencia')?.value;
        if (cdp && vigencia) {
          this.obtenerCDP(vigencia, cdp);
        }
      });
  }

  obtenerNumeroDisponibilidad(vigencia: string) {
    this.isLoading = true;
    this.cdps = [];
    this.cdpsSinResultados = false;
    this.errorCdps = false;
    this.form.get('cdp')?.reset();

    this.cdpsService
      .get(
        `cdps/numeros-disponibilidad?vigencia=${vigencia}&unidad_ejecutora=${this.unidadEjecutora}`
      )
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.isLoading = false;
          this.cdRef.detectChanges();
        })
      )
      .subscribe({
        next: (response: any) => {
          if (response.Status === 200) {
            const uniqueCDPs = new Map<string, CDPData>();

            (response.Data || []).forEach((cdp: CDPData) => {
              if (
                esCdpVigente(cdp) &&
                !uniqueCDPs.has(cdp.numero_disponibilidad)
              ) {
                uniqueCDPs.set(cdp.numero_disponibilidad, cdp);
              }
            });

            this.cdps = Array.from(uniqueCDPs.values()).map((cdp) => ({
              Id: cdp.numero_disponibilidad,
              Nombre: cdp.numero_disponibilidad,
            }));

            this.sortCDPs();
            this.cdpsSinResultados = uniqueCDPs.size === 0;
          } else {
            this.errorCdps = true;
            console.error('Error loading CDPs:', response.Message);
          }
        },
        error: (error) => {
          if (error?.status === 404) {
            this.cdpsSinResultados = true;
          } else {
            this.errorCdps = true;
            console.error('Error loading CDPs:', error);
          }
        },
      });
  }

  obtenerCDP(vigencia: string, numeroDisponibilidad: string) {
    this.isLoading = true;
    this.cdpsService
      .get(
        `cdps?vigencia=${vigencia}&unidad_ejecutora=${this.unidadEjecutora}&numero_disponibilidad=${numeroDisponibilidad}`
      )
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.isLoading = false;
          this.cdRef.detectChanges();
        })
      )
      .subscribe({
        next: (response: any) => {
          if (response.Status === 200) {
            const newCDP = response.Data[0]; //La respuesta puede retornar varias veces el mismo CDP
            if (newCDP) {
              newCDP.valor_a_tomar = this.parseNumero(newCDP.valor_contratacion);
              this.selectedCDP = [...this.selectedCDP, newCDP];
              this.cdpsService.updateLocalCDP(this.selectedCDP);
              this.updateValorAcumulado();
              this.removeSelectedCDPsFromList();
              this.form.get('cdp')?.reset();
            }
          } else {
            console.error('Error loading row data:', response.Message);
          }
        },
        error: (error) => {
          console.error('Error loading row data:', error);
        },
      });
  }

  /** CDP de la tabla que aún no están guardados en el CRUD para este contrato. */
  cdpsSinAsociar(): CDP[] {
    return this.selectedCDP.filter(
      (cdp) =>
        !this.cdpsContrato.some(
          (guardado) =>
            Number(guardado.numero_cdp_id) === parseInt(cdp.numero_disponibilidad, 10) &&
            (guardado.vigencia_cdp_id == null || Number(guardado.vigencia_cdp_id) === Number(cdp.vigencia))
        )
    );
  }

  removeSelectedCDPsFromList() {
    this.cdps = this.cdps.filter(
      (cdp) =>
        !this.selectedCDP.some(
          (selected) => selected.numero_disponibilidad === cdp.Id
        )
    );
  }

  async guardarListaCDP() {
    if (this.guardando()) return;
    const contratoId = this.contratoGeneral()?.id as number;
    if (!contratoId) {
      this.alertService.showErrorAlert(
        'Primero debe guardar los Datos Básicos del Contrato (Sección 1) antes de asociar los CDPs.'
      );
      return;
    }

    this.guardando.set(true);
    try {
      // Guardar en servicio local (conservando el valor_a_tomar para distribuir antes o después)
      this.cdpsService.updateLocalCDP(this.selectedCDP);

      // Filtrar solo los CDPs que aún no han sido persistidos en el CRUD para este contrato
      const cdpsNuevos = this.cdpsSinAsociar();

      if (cdpsNuevos.length > 0) {
        const cdpsGuardarCrud: CDPContratoCRUD[] = cdpsNuevos.map((cdp) => ({
          numero_cdp_id: parseInt(cdp.numero_disponibilidad, 10),
          fecha_registro: aFechaCrud(new Date()),
          vigencia_cdp_id: parseInt(cdp.vigencia, 10),
          contrato_general_id: { id: contratoId },
          valor_a_tomar: this.valorATomar(cdp),
        }));

        const respuestas = await Promise.all(
          cdpsGuardarCrud.map((cdp) =>
            firstValueFrom(this.contratoGeneralCrudService.postCdp(cdp))
          )
        );

        respuestas.forEach((res, idx) => {
          const guardado = res?.Data ?? res ?? cdpsGuardarCrud[idx];
          if (guardado) {
            this.cdpsContrato.push(guardado);
          }
        });
      }

      await this.actualizarValoresATomar();

      this.cdpGuardado.emit(this.selectedCDP);
      this.alertService.showSuccessAlert(
        'Los CDPs han sido asociados correctamente. Puede ajustar o distribuir los valores a continuación.'
      );
    } catch (error) {
      this.alertService.showErrorAlert(
        'No se ha podido guardar la lista de CDPs'
      );
    } finally {
      this.guardando.set(false);
    }
  }

  parseNumero(valor: any): number {
    if (valor === null || valor === undefined) return 0;
    if (typeof valor === 'number') return isNaN(valor) ? 0 : valor;
    const limpio = valor.toString().replace(/[^0-9.-]+/g, '');
    const num = parseFloat(limpio);
    return isNaN(num) ? 0 : num;
  }

  /** Valor a tomar del CDP; si no se ha diligenciado, el total del CDP. */
  private valorATomar(cdp: CDP): number {
    return cdp.valor_a_tomar !== undefined && cdp.valor_a_tomar !== null && cdp.valor_a_tomar !== ''
      ? this.parseNumero(cdp.valor_a_tomar)
      : this.parseNumero(cdp.valor_contratacion);
  }

  /** CDP consultado en financiera con el valor a tomar guardado en el CRUD; si es null, el total del CDP. */
  private conValorGuardado(cdp: CDP, guardado: CDPContratoCRUD): CDP {
    const valor = guardado.valor_a_tomar;
    return {
      ...cdp,
      valor_a_tomar:
        valor !== undefined && valor !== null
          ? Number(valor)
          : this.parseNumero(cdp.valor_contratacion),
    };
  }

  /**
   * PUT de valor_a_tomar en los CDP ya guardados cuyo valor difiere del que tiene el CRUD
   * (también si allá está en null). El PUT del CRUD es parcial: solo se envía ese campo.
   */
  private async actualizarValoresATomar(): Promise<void> {
    for (const cdp of this.selectedCDP) {
      const guardado = this.cdpsContrato.find(
        (c) => Number(c.numero_cdp_id) === parseInt(cdp.numero_disponibilidad, 10)
      );
      const valor = this.valorATomar(cdp);
      const sinCambio =
        guardado?.valor_a_tomar !== undefined &&
        guardado?.valor_a_tomar !== null &&
        Number(guardado.valor_a_tomar) === valor;
      if (!guardado?.id || sinCambio) {
        continue;
      }
      const res: ApiResponse<CDPContratoCRUD> = await firstValueFrom(
        this.contratoGeneralCrudService.putCdp(guardado.id, { valor_a_tomar: valor })
      );
      guardado.valor_a_tomar = res?.Data?.valor_a_tomar ?? valor;
    }
  }

  onValorTomarChange(element: CDP) {
    const max = this.parseNumero(element.valor_contratacion);
    let valor = this.parseNumero(element.valor_a_tomar);

    if (valor < 0) {
      element.valor_a_tomar = 0;
      valor = 0;
    } else if (valor > max) {
      this.alertService.showAlert(
        `El valor a tomar no puede exceder el total aprobado del CDP ($ ${max.toLocaleString('es-CO')}).`,
        'Límite de CDP excedido'
      );
      element.valor_a_tomar = max;
      valor = max;
    }

    this.updateValorAcumulado();
    this.cdpsService.updateLocalCDP(this.selectedCDP);
  }

  updateValorAcumulado() {
    const valorAcumulado = this.selectedCDP.reduce((sum, row) => {
      const valor =
        row.valor_a_tomar !== undefined && row.valor_a_tomar !== null && row.valor_a_tomar !== ''
          ? this.parseNumero(row.valor_a_tomar)
          : this.parseNumero(row.valor_contratacion);
      return sum + valor;
    }, 0);

    this.form.get('valorAcumulado')?.setValue(valorAcumulado);
  }

  CargarRolOrdenadores(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.ordenadoresSupervisoresMidService
        .getRolOrdenadores()
        .subscribe({
          next: (response: any) => {
            if (response.Status === 200) {
              this.ordenadores = (response.Data || []).map((o: any) => ({
                ...o,
                Id: Number(o.id ?? o.Id),
                Nombre: o.rol ?? o.Nombre,
              }));
              this.setOrdenadorGuardado();
              resolve(true);
            } else {
              reject('Error en la respuesta del servidor');
            }
          },
          error: (error) => reject(error),
        });
    });
  }

  CargarOrdenadorActuales(rol: number) {
    this.ordenadoresSupervisoresMidService
      .getOrdenadorActuales(rol)
      .subscribe(async (response: any) => {
        if (response.Status === 200 && response.Data?.[0]) {
          const id = Number(response.Data[0].id);
          this.ordenadorArgoId = Number.isFinite(id) && id > 0 ? id : null;
          this.form
            .get('nombreOrdenador')
            ?.setValue(response.Data[0].nombre_ordenador);
        } else {
          this.ordenadorArgoId = null;
          this.form.get('ordenadorGasto')?.reset();
          this.form.get('nombreOrdenador')?.reset();
          this.alertService.showErrorAlert(
            'No se encontraron ordenadores para el rol seleccionado'
          );
        }
      });
  }

  /** Peso colombiano por id (environment) o por código COP en Parámetros. */
  esPesos(id_moneda: number | string | null | undefined): boolean {
    const moneda = this.monedas.find((m) => Number(m.Id) === Number(id_moneda));
    return (
      Number(id_moneda) === environment.PESO_COLOMBIANO_ID ||
      (moneda?.CodigoAbreviacion ?? '').trim().toUpperCase() === 'COP'
    );
  }

  /** Valor y tasa en moneda extranjera para el PUT: números si la moneda no es pesos; si no, null. */
  private valoresMonedaExtranjera(raw: { tipoMoneda: number | null; monedaExtranjera: unknown; tasaCambio: unknown }): {
    valor_contrato_me: number | null;
    valor_tasa_cambio: number | null;
  } {
    if (this.esPesos(raw.tipoMoneda)) {
      return { valor_contrato_me: null, valor_tasa_cambio: null };
    }
    return {
      valor_contrato_me: this.aNumero(raw.monedaExtranjera),
      valor_tasa_cambio: this.aNumero(raw.tasaCambio),
    };
  }

  private aNumero(valor: unknown): number | null {
    if (valor === null || valor === undefined || valor === '') return null;
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }

  /** Lo guardado en el CRUD; si no hay, lo que el usuario ya tenía escrito. */
  private numeroOActual(guardado: number | null | undefined, actual: unknown): number | null {
    return guardado != null ? this.aNumero(guardado) : this.aNumero(actual);
  }

  CambioMoneda(id_moneda: number) {
    const esCop = this.esPesos(id_moneda);

    this.showCambioMonedaFields = !esCop;

    const monedaFields = ['monedaExtranjera', 'tasaCambio'];

    [...monedaFields].forEach((field) => {
      const control = this.form.get(field);
      if (control) {
        control.reset();
        if (this.showCambioMonedaFields && monedaFields.includes(field)) {
          control.setValidators([Validators.required, mayorQueCero]);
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

  // Método para manejar la entrada de solo números

  onlyNumbers(event: KeyboardEvent) {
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

  sortCDPs() {
    this.cdps.sort((a, b) => {
      const numA = parseInt(a.Id, 10);
      const numB = parseInt(b.Id, 10);
      return numA - numB;
    });
  }

  async eliminarCDP(cdpAEliminar: CDP) {
    const contratoId = this.contratoGeneral()?.id as number;
    try {
      if (contratoId) {
        const cdpContrato = this.cdpsContrato.find(
          (c) =>
            Number(c.numero_cdp_id) === parseInt(cdpAEliminar.numero_disponibilidad, 10)
        );

        if (cdpContrato && cdpContrato.id) {
          await firstValueFrom(
            this.contratoGeneralCrudService.deleteCdp(cdpContrato.id)
          );
          // Borrado en el CRUD (queda inactivo): deja de contar como guardado, así que si se
          // vuelve a agregar se registra con POST y no con PUT al registro inactivo.
          this.cdpsContrato = this.cdpsContrato.filter((c) => c.id !== cdpContrato.id);
        }

        this.selectedCDP = this.selectedCDP.filter(
          (cdp) =>
            cdp.numero_disponibilidad !== cdpAEliminar.numero_disponibilidad
        );

        this.updateValorAcumulado();

        this.cdps.push({
          Id: cdpAEliminar.numero_disponibilidad,
          Nombre: cdpAEliminar.numero_disponibilidad,
        });

        this.cdpsService.updateLocalCDP(this.selectedCDP);

        this.sortCDPs();

        await this.alertService.showSuccessAlert('CDP eliminado correctamente');
      }
    } catch (error) {
      this.alertService.showErrorAlert('Hubo un error al eliminar el CDP');
    }

    this.form.get('cdp')?.reset();
  }

  async onInView(inView: boolean) {
    if (inView) {
      //this.loadSavedData();
    } else {
      console.log('Paso Info Presupuestal - out of view');
    }
  }

  private async handleError(error: any): Promise<void> {
    this.alertService.showErrorAlert(
      'Ocurrió un error al cargar los datos iniciales',
      'Error al cargar los datos iniciales'
    );
  }
}

/** Valor y tasa en moneda extranjera: obligatorios y mayores que cero. */
function mayorQueCero(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (valor === null || valor === undefined || valor === '') return null;
  return Number(valor) > 0 ? null : { mayorQueCero: true };
}
