import { ChangeDetectorRef, Component, OnInit, ViewChild, inject } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { ParametrosService } from 'src/app/services/parametros.service';
import { environment } from 'src/environments/environment';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { Router, ActivatedRoute } from '@angular/router';
import { ContratoGeneralMidService, motivoDelMid } from 'src/app/services/contrato-general-mid.service';
import { RolService } from 'src/app/services/rol.service';
import { ModalObservacionesComponent } from './modal-observaciones/modal-observaciones.component';
import { ModalSeleccionarUeComponent } from './modal-seleccionar-ue/modal-seleccionar-ue.component';
import { ModalValidarContratistaComponent } from './modal-validar-contratista/modal-validar-contratista.component';
import {
  ModalEnviarAprobacionComponent,
  ModalEnviarAprobacionResultado,
} from './modal-enviar-aprobacion/modal-enviar-aprobacion.component';
import {
  ModalAprobacionMasivaComponent,
  ModalAprobacionMasivaResultado,
} from './modal-aprobacion-masiva/modal-aprobacion-masiva.component';
import {
  ModalRechazoMasivoComponent,
  ModalRechazoMasivoResultado,
} from './modal-rechazo-masivo/modal-rechazo-masivo.component';
import {
  ModalValidacionResponsablesComponent,
  ModalValidacionResponsablesResultado,
} from './modal-validacion-responsables/modal-validacion-responsables.component';
import {
  ValidacionResponsablesService,
  esFirmadoPorOrdenador,
} from 'src/app/services/validacion-responsables.service';
import { SelectionModel } from '@angular/cdk/collections';
import { MatDialog } from '@angular/material/dialog';
import { CambioEstadoContrato, ContratoGeneral, ParametroResponse } from 'src/app/types/types';
import { accionesPorRolYEstado } from 'src/app/utils/accionesPorRolYEstado';
import {
  EVENTOS,
  Evento,
  TransicionEstado,
  esFirmaDelJefe,
  eventosDisponibles,
  pasosDeAprobacion,
  rolEnTurno,
  transicionActiva,
} from 'src/app/utils/maquina-estados';
import {
  ModalMotivosRechazoComponent,
  ResultadoModalMotivos,
} from '../revision-contrato/modal-motivos-rechazo/modal-motivos-rechazo.component';
import { textosMensaje } from 'src/app/utils/rolesEstados';
import { UserService } from 'src/app/services/user.service';
import {
  Observable,
  catchError,
  concatMap,
  from,
  last,
  map,
  of,
  switchMap,
  tap,
  throwError,
  toArray,
} from 'rxjs';
import { MinutaDocumentoService } from 'src/app/services/minuta-documento.service';
import { mensajeDeErrorMinuta } from 'src/app/services/minuta-mid.service';
import { MENSAJES_MINUTA } from 'src/app/core/constants/mensajes-minuta';
import { unidadesTablero } from 'src/app/utils/tablero.utils';
import {
  MomentDateAdapter,
  MAT_MOMENT_DATE_ADAPTER_OPTIONS,
} from '@angular/material-moment-adapter';
import {
  DateAdapter,
  MAT_DATE_FORMATS,
  MAT_DATE_LOCALE,
} from '@angular/material/core';
import { AlertService } from 'src/app/services/alert.service';
import {
  esAbogadoDeLaUnidad,
  esJefeDeLaUnidad,
  PermisoEdicionService,
  puedeEditarContrato,
} from 'src/app/services/permiso-edicion.service';
import { AmparosRequeridosService } from 'src/app/services/amparos-requeridos.service';

export const FORMATO_LOCAL_FECHA = {
  parse: {
    dateInput: 'YYYY-MM-DD',
  },
  display: {
    dateInput: 'YYYY-MM-DD',
    monthYearLabel: 'MMM YYYY',
    dateA11yLabel: 'LL',
    monthYearA11yLabel: 'MMMM YYYY',
  },
};

export interface PestanaEstado {
  nombre: string;
  valor: string;
  count: number;
}

export type RolConsulta = 'JEFE' | 'ABOGADO' | 'ORDENADOR' | 'PROVEEDOR' | 'SUPERVISOR';

@Component({
  selector: 'app-consulta-contrato',
  templateUrl: './consulta-contrato.component.html',
  styleUrls: ['./consulta-contrato.component.css'],
  providers: [
    {
      provide: DateAdapter,
      useClass: MomentDateAdapter,
      deps: [MAT_DATE_LOCALE, MAT_MOMENT_DATE_ADAPTER_OPTIONS],
    },
    { provide: MAT_DATE_FORMATS, useValue: FORMATO_LOCAL_FECHA },
  ],
  standalone: false
})
export class ConsultaContratoComponent implements OnInit {
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  dataSource = new MatTableDataSource<ContratoGeneral>();
  isLoading = false;
  totalRegistros = 0;
  tamanioPagina = 10;
  paginaActual = 0;
  roles: string[] = [];
  usuarioId: number = 1;
  private personaSesion: number | null = null;
  private readonly creadores = new Map<number, number | null>();
  private readonly permisoEdicion = inject(PermisoEdicionService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly amparosRequeridos = inject(AmparosRequeridosService);
  private readonly validacionResponsables = inject(ValidacionResponsablesService);
  documentoUsuario: string = '';

  // Control de Rol y Modo Pruebas
  rolActivo: RolConsulta | null = null;
  mostrarSelectorRol: boolean = Boolean(environment.MOSTRAR_SELECTOR_ROL);

  // Unidades ejecutoras de los roles del tablero: el resumen de estados solo consulta las suyas
  unidadesPanel: number[] = [];

  get esRolGestion(): boolean {
    return this.rolActivo === 'JEFE' || this.rolActivo === 'ABOGADO';
  }

  // Selector de Vigencia (Por defecto el año de la vigencia presente)
  vigenciaSeleccionada: string = new Date().getFullYear().toString();

  // Tipos de parámetros requeridos para la consulta y filtros
  tiposParametrosRequeridos: number[] = [
    environment.UNIDAD_EJECUTORA_ID,
    environment.VIGENCIA_ID,
    environment.TIPO_CONTRATO_ID,
    environment.TIPO_PERSONA_ID,
    environment.TIPO_ESTADO_ID,
  ];

  // Parámetros maestros
  unidadEjecutora: ParametroResponse[] = [];
  vigencia: ParametroResponse[] = [];
  tipoContratoId: ParametroResponse[] = [];
  tipoPersona: ParametroResponse[] = [];
  numeroElaboracion: any[] = [];
  numeroContrato: any[] = [];
  contratista: any[] = [];
  estado: ParametroResponse[] = [];
  fechaDesde: any[] = [];
  fechaHasta: any[] = [];

  // Control de colapso de filtros superiores
  filtrosExpandidos: boolean = false;

  // Pestañas superiores de estado con conteos (IDs numéricos de base de datos)
  estadoTabActivo: string = '';
  pestanasEstados: PestanaEstado[] = [
    { nombre: 'Todos', valor: '', count: 0 },
    {
      nombre: 'Por suscribir',
      valor: String(environment.ESTADOS_GENERALES?.POR_SUSCRIBIR || 6773),
      count: 0,
    },
    {
      nombre: 'Suscrito',
      valor: String(environment.ESTADOS_GENERALES?.SUSCRITO || 6774),
      count: 0,
    },
    {
      nombre: 'Declinado',
      valor: String(environment.ESTADOS_GENERALES?.DECLINADO || 6775),
      count: 0,
    },
    {
      nombre: 'Legalizado',
      valor: String(environment.ESTADOS_GENERALES?.LEGALIZADO || 6776),
      count: 0,
    },
    {
      nombre: 'En ejecución',
      valor: String(environment.ESTADOS_GENERALES?.EN_EJECUCION || 6777),
      count: 0,
    },
  ];

  // Selección múltiple para aprobación/rechazo masivo del Jefe de Contratación
  seleccionContratos = new SelectionModel<ContratoGeneral>(true, []);

  // Columnas de la tabla (Incluye columna propia de estado con diseño de píldora)
  displayedColumns: string[] = [
    'numero_contrato',
    'vigencia',
    'tipoContratoId',
    'tipo_persona',
    'contratista',
    'valor_contrato',
    'unidadEjecutora',
    'estado',
    'fecha_registro',
    'fecha_aprobado',
    'acciones',
  ];

  get columnasVisibles(): string[] {
    if (this.rolActivo === 'JEFE') {
      return ['select', ...this.displayedColumns];
    }
    return this.displayedColumns;
  }

  constructor(
    private alertService: AlertService,
    public dialog: MatDialog,
    private _formBuilder: FormBuilder,
    private parametrosService: ParametrosService,
    private contratoMidService: ContratoGeneralMidService,
    private userService: UserService,
    private rolService: RolService,
    private router: Router,
    private route: ActivatedRoute,
    private minutaDocumentoService: MinutaDocumentoService
  ) {}

  form = this._formBuilder.group({
    unidadEjecutora: [''],
    vigencia: [new Date().getFullYear().toString()],
    tipoContratoId: [''],
    tipoPersona: [''],
    numeroElaboracion: [''],
    numeroContrato: [''],
    contratista: [''],
    estado: [''],
    fechaDesde: [''],
    fechaHasta: [''],
  });

  async ngOnInit(): Promise<void> {
    try {
      if (!this.rolService.getRol() || this.rolService.getRol().length === 0) {
        await this.rolService.cargarRol();
      }
    } catch {
      // Ignorar fallback en pruebas
    }
    try {
      const id = await this.userService.getPersonaId();
      if (id) this.usuarioId = id;
      if (Number.isInteger(id) && id > 0) this.personaSesion = id;
    } catch {
      // Ignorar fallback en pruebas
    }
    try {
      const doc = await this.userService.getUserDocument();
      if (doc) this.documentoUsuario = String(doc).trim();
    } catch {
      // Ignorar fallback en pruebas
    }
    this.roles = this.rolService.getRol();
    this.unidadesPanel = unidadesTablero(this.roles || []);
    this.determinarRolInicial();
    await this.loadInitialData();

    this.form.get('fechaDesde')?.valueChanges.subscribe((value) => {
      if (value) {
        const fechaHasta = this.form.get('fechaHasta')?.value;
        if (fechaHasta && new Date(value) > new Date(fechaHasta)) {
          this.form.patchValue({
            fechaDesde: fechaHasta,
          });
        }
      }
    });

    this.form.get('fechaHasta')?.valueChanges.subscribe((value) => {
      if (value) {
        const fechaDesde = this.form.get('fechaDesde')?.value;
        if (fechaDesde && new Date(value) < new Date(fechaDesde)) {
          this.form.patchValue({
            fechaHasta: fechaDesde,
          });
        }
      }
    });

    this.consultar();
  }

  determinarRolInicial(): void {
    const r = new Set(this.roles || []);
    const algun = (...nombres: string[]) => nombres.some((x) => r.has(x));
    if (algun('JEFE_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_IDEXUD')) {
      this.rolActivo = 'JEFE';
    } else if (algun('ORDENADOR_DEL_GASTO')) {
      this.rolActivo = 'ORDENADOR';
    } else if (algun('ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD')) {
      this.rolActivo = 'ABOGADO';
    } else if (algun('SUPERVISOR')) {
      this.rolActivo = 'SUPERVISOR';
    } else if (algun('PROVEEDOR', 'CONTRATISTA')) {
      this.rolActivo = 'PROVEEDOR';
    } else {
      this.rolActivo = null;
    }
  }

  cambiarRolPruebas(nuevoRol: RolConsulta): void {
    this.rolActivo = nuevoRol;
    this.seleccionContratos.clear();
    this.actualizarMetricasYAlertas();
    this.consultar();
  }

  onVigenciaChange(nuevaVigencia: string): void {
    this.vigenciaSeleccionada = nuevaVigencia;
    this.form.patchValue({ vigencia: nuevaVigencia });
    this.consultar();
  }

  seleccionarPestanaEstado(valorEstado: string): void {
    this.estadoTabActivo = valorEstado;
    this.form.patchValue({ estado: valorEstado });
    this.consultar();
  }

  // Modales interactivas
  abrirModalCrearContrato(): void {
    if (!this.esRolGestion) return;
    const dialogRef = this.dialog.open(ModalSeleccionarUeComponent, {
      width: '560px',
      maxWidth: '92vw',
      disableClose: false,
    });

    dialogRef.afterClosed().subscribe((unidadEjecutora) => {
      if (unidadEjecutora) {
        // Al seleccionar la UE y presionar 'Validar contratista', se abre la validación
        const dialogValidar = this.dialog.open(ModalValidarContratistaComponent, {
          width: '740px',
          maxWidth: '92vw',
          disableClose: false,
          data: { unidadEjecutora },
        });

        dialogValidar.afterClosed().subscribe((res) => {
          if (res && res.contratista) {
            this.router.navigate(['registrar'], {
              relativeTo: this.route.parent,
              state: {
                unidadEjecutora: unidadEjecutora.codigo,
                unidadEjecutoraId: unidadEjecutora.id,
                unidadEjecutoraNombre: unidadEjecutora.nombre,
                contratistaPrevalidado: res.contratista,
                bloquearContratista: true,
              },
            });
          }
        });
      }
    });
  }

  abrirModalValidarContratista(): void {
    if (!this.esRolGestion) return;
    const dialogRef = this.dialog.open(ModalValidarContratistaComponent, {
      width: '740px',
      maxWidth: '92vw',
      disableClose: false,
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res && res.contratista) {
        if (res.unidadEjecutora) {
          this.router.navigate(['registrar'], {
            relativeTo: this.route.parent,
            state: {
              unidadEjecutora: res.unidadEjecutora.codigo,
              unidadEjecutoraId: res.unidadEjecutora.id,
              unidadEjecutoraNombre: res.unidadEjecutora.nombre,
              contratistaPrevalidado: res.contratista,
              bloquearContratista: true,
            },
          });
        } else {
          // Si no se había seleccionado la Unidad Ejecutora, la solicita antes de registrar
          const dialogUe = this.dialog.open(ModalSeleccionarUeComponent, {
            width: '560px',
            maxWidth: '92vw',
          });

          dialogUe.afterClosed().subscribe((ue) => {
            if (ue) {
              this.router.navigate(['registrar'], {
                relativeTo: this.route.parent,
                state: {
                  unidadEjecutora: ue.codigo,
                  unidadEjecutoraId: ue.id,
                  unidadEjecutoraNombre: ue.nombre,
                  contratistaPrevalidado: res.contratista,
                  bloquearContratista: true,
                },
              });
            }
          });
        }
      }
    });
  }

  // Obtiene el identificador de estado interno del contrato a partir de estado_interno_parametro_id
  getEstadoInternoId(contrato: ContratoGeneral): number | undefined {
    const raw =
      contrato?.estados?.estado_interno_parametro_id ??
      (Array.isArray(contrato?.estados) ? contrato.estados[0]?.estado_interno_parametro_id : undefined) ??
      (contrato as any)?.estado_interno_parametro_id;

    if (raw !== undefined && raw !== null && !isNaN(Number(raw)) && Number(raw) > 0) {
      return Number(raw);
    }

    return undefined;
  }

  // Ayudante de clases de color para la píldora de estado (Estilos refinados con dot)
  getEstadoBadgeClass(contrato: ContratoGeneral): string {
    const estadoInternoId = this.getEstadoInternoId(contrato);
    if (estadoInternoId === environment.ESTADOS_INTERNOS.APROBADO_JEFE) {
      return 'status-vobo';
    }
    if (estadoInternoId === environment.ESTADOS_INTERNOS.EN_REVISION_JEFE) {
      return 'status-por-aprobar';
    }
    if (estadoInternoId === environment.ESTADOS_INTERNOS.RECHAZADO) {
      return 'status-rechazado';
    }
    if (estadoInternoId === environment.ESTADOS_INTERNOS.BORRADOR) {
      return 'status-borrador';
    }

    const estadoParamId =
      contrato?.estados?.estado_parametro_id ||
      (contrato as any)?.estado ||
      (contrato as any)?.estado_id;

    const idStr = String(estadoParamId);
    if (idStr === String(environment.ESTADOS_GENERALES?.EN_EJECUCION || 6777)) {
      return 'status-ejecucion';
    }
    if (idStr === String(environment.ESTADOS_GENERALES?.POR_SUSCRIBIR || 6773)) {
      return 'status-suscribir';
    }
    if (idStr === String(environment.ESTADOS_GENERALES?.SUSCRITO || 6774)) {
      return 'status-suscrito';
    }
    if (idStr === String(environment.ESTADOS_GENERALES?.LEGALIZADO || 6776)) {
      return 'status-legalizado';
    }
    if (idStr === String(environment.ESTADOS_GENERALES?.DECLINADO || 6775)) {
      return 'status-declinado';
    }

    const estadoNombre = (
      contrato?.estados?.nombre_estado ||
      contrato?.estados?.estado_nombre ||
      this.getEstadoNombre(contrato) ||
      ''
    )
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (estadoNombre.includes('ejecucion') || estadoNombre.includes('activo')) {
      return 'status-ejecucion';
    }
    if (
      estadoNombre.includes('suscribir') ||
      estadoNombre.includes('revision') ||
      estadoNombre.includes('pendiente')
    ) {
      return 'status-suscribir';
    }
    if (estadoNombre.includes('suscrito')) {
      return 'status-suscrito';
    }
    if (
      estadoNombre.includes('legalizado') ||
      estadoNombre.includes('perfeccionado')
    ) {
      return 'status-legalizado';
    }
    if (
      estadoNombre.includes('declinado') ||
      estadoNombre.includes('cancelado') ||
      estadoNombre.includes('rechazado')
    ) {
      return 'status-declinado';
    }
    return 'status-borrador';
  }

  getEstadoNombre(contrato: ContratoGeneral): string {
    const estadoInternoId = this.getEstadoInternoId(contrato);
    if (estadoInternoId === environment.ESTADOS_INTERNOS.APROBADO_JEFE) {
      return 'VoBo Jefatura';
    }
    if (estadoInternoId === environment.ESTADOS_INTERNOS.EN_REVISION_JEFE) {
      return this.esContratoDeFirmaDelJefe(contrato) ? 'Por firmar' : 'Por aprobar';
    }
    if (estadoInternoId === environment.ESTADOS_INTERNOS.RECHAZADO) {
      return 'Rechazado';
    }
    if (estadoInternoId === environment.ESTADOS_INTERNOS.BORRADOR) {
      return 'Borrador';
    }

    // `estado_parametro` es el nombre del estado general que el MID entrega junto a su id.
    const rawNombre =
      contrato?.estados?.nombre_estado ||
      contrato?.estados?.estado_nombre ||
      contrato?.estados?.estado_parametro ||
      (contrato as any)?.estado_nombre;

    if (rawNombre && isNaN(Number(rawNombre))) {
      return this.capitalizarTexto(rawNombre);
    }

    const estadoParamId =
      contrato?.estados?.estado_parametro_id ||
      (contrato as any)?.estado ||
      (contrato as any)?.estado_id;

    if (estadoParamId !== undefined && estadoParamId !== null && estadoParamId !== '') {
      if (this.estado && this.estado.length > 0) {
        const encontrado = this.estado.find((e) => String(e.Id) === String(estadoParamId));
        if (encontrado?.Nombre) return this.capitalizarTexto(encontrado.Nombre);
      }

      const idStr = String(estadoParamId);
      if (idStr === String(environment.ESTADOS_GENERALES?.POR_SUSCRIBIR || 6773)) return 'Por suscribir';
      if (idStr === String(environment.ESTADOS_GENERALES?.SUSCRITO || 6774)) return 'Suscrito';
      if (idStr === String(environment.ESTADOS_GENERALES?.DECLINADO || 6775)) return 'Declinado';
      if (idStr === String(environment.ESTADOS_GENERALES?.LEGALIZADO || 6776)) return 'Legalizado';
      if (idStr === String(environment.ESTADOS_GENERALES?.EN_EJECUCION || 6777)) return 'En ejecución';
    }

    return 'Sin estado';
  }

  tieneVoBoJefatura(contrato: ContratoGeneral): boolean {
    return this.getEstadoInternoId(contrato) === environment.ESTADOS_INTERNOS.APROBADO_JEFE;
  }

  esContratoRechazado(contrato: ContratoGeneral): boolean {
    return this.getEstadoInternoId(contrato) === environment.ESTADOS_INTERNOS.RECHAZADO;
  }

  esContratoPorAprobar(contrato: ContratoGeneral): boolean {
    return this.getEstadoInternoId(contrato) === environment.ESTADOS_INTERNOS.EN_REVISION_JEFE;
  }

  /** El paso del jefe en el estado del contrato es firmar la minuta (IDEXUD), no darle el VoBo. */
  esContratoDeFirmaDelJefe(contrato: ContratoGeneral): boolean {
    return esFirmaDelJefe(Number(contrato.unidad_ejecutora_id), this.estadoParaFlujo(contrato));
  }

  /** Hay al menos un contrato seleccionado al que el VoBo masivo puede aplicarse. */
  get haySeleccionAprobable(): boolean {
    return this.seleccionContratos.selected.some((c) => !this.esContratoDeFirmaDelJefe(c));
  }

  /** Hay contratos seleccionados cuya firma del jefe solo se registra desde «Revisar Contrato». */
  get haySeleccionDeFirma(): boolean {
    return this.seleccionContratos.selected.some((c) => this.esContratoDeFirmaDelJefe(c));
  }

  get contratosPorAprobarVisibles(): ContratoGeneral[] {
    return (this.dataSource.data || []).filter((c) => this.esContratoPorAprobar(c));
  }

  estanTodosSeleccionados(): boolean {
    const numSeleccionados = this.seleccionContratos.selected.length;
    const numPorAprobar = this.contratosPorAprobarVisibles.length;
    return numPorAprobar > 0 && numSeleccionados === numPorAprobar;
  }

  toggleTodosLosContratos(): void {
    if (this.estanTodosSeleccionados()) {
      this.seleccionContratos.clear();
      return;
    }
    this.contratosPorAprobarVisibles.forEach((row) => this.seleccionContratos.select(row));
  }

  get valorTotalSeleccionado(): number {
    return this.seleccionContratos.selected.reduce(
      (acc, c) => acc + (Number(c.valor_pesos) || 0),
      0
    );
  }

  get valorTotalSeleccionadoFormateado(): string {
    try {
      return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0,
      }).format(this.valorTotalSeleccionado);
    } catch {
      return `$ ${this.valorTotalSeleccionado.toLocaleString('es-CO')}`;
    }
  }

  private capitalizarTexto(texto: string): string {
    if (!texto) return '';
    const str = String(texto).trim();
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  }

  getNumeroContratoDisplay(row: any): string {
    const numero = row?.numero_contrato ? String(row.numero_contrato).trim() : '';
    if (numero) return numero;
    const consecutivo = row?.consecutivo_elaboracion ? String(row.consecutivo_elaboracion).trim() : '';
    if (consecutivo) return `Elab. ${consecutivo}`;
    return row?.id ? `#${row.id}` : 'Por asignar';
  }

  getFechaRegistro(row: any): any {
    return row?.fecha_creacion ?? row?.fechaCreacion ?? row?.fecha_registro ?? null;
  }

  getNombreTipoContrato(tipoId: any): string {
    if (!tipoId && tipoId !== 0) return 'Sin definir';
    if (this.tipoContratoId && this.tipoContratoId.length > 0) {
      const match = this.tipoContratoId.find(
        (t) => String(t.Id) === String(tipoId) || String(t.Nombre) === String(tipoId)
      );
      if (match) return match.Nombre;
    }
    return String(tipoId);
  }

  getTipoPersona(row: any): string {
    const tipo =
      row?.contratista?.tipo_persona ??
      row?.contratista?.tipo_persona_id ??
      row?.tipo_persona ??
      row?.tipo_persona_id;
    if (tipo === undefined || tipo === null || String(tipo).trim() === '') {
      return 'Sin registrar';
    }
    if (this.tipoPersona && this.tipoPersona.length > 0) {
      const match = this.tipoPersona.find(
        (p) => String(p.Id) === String(tipo) || String(p.Nombre) === String(tipo)
      );
      if (match) return match.Nombre;
    }

    const texto = String(tipo).trim();
    if (/^\d+$/.test(texto)) {
      return 'Sin registrar';
    }

    const normalizado = texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    if (normalizado === 'NATURAL' || normalizado === 'PERSONA NATURAL') {
      return 'Persona Natural';
    }
    if (normalizado === 'JURIDICA' || normalizado === 'PERSONA JURIDICA') {
      return 'Persona Jurídica';
    }
    return texto;
  }

  getNombreContratista(row: any): string {
    if (!row?.contratista) return 'Sin asignar';
    const c = row.contratista;
    const nombre = c.nombre || c.NombreCompleto || c.nom_proveedor || c.razon_social;
    return nombre ? String(nombre).trim() : 'Sin asignar';
  }

  getDocumentoContratista(row: any): string | null {
    if (!row?.contratista) return null;
    const c = row.contratista;
    return c.numero_documento || c.num_documento || c.identificacion || null;
  }

  private parsearValorNumerico(raw: unknown): number | null {
    if (raw === undefined || raw === null || raw === '') {
      return null;
    }
    const num = Number(raw);
    return Number.isNaN(num) ? null : num;
  }

  private resolverMonedaExtranjera(row: any): string | null {
    const codigo = row?.tipo_moneda_codigo
      ? String(row.tipo_moneda_codigo).trim().toUpperCase()
      : '';
    if (codigo && !/^\d+$/.test(codigo)) {
      return codigo;
    }

    const rawMoneda = row?.tipo_moneda ?? row?.tipo_moneda_id;
    if (rawMoneda === undefined || rawMoneda === null) {
      return null;
    }

    const texto = String(rawMoneda).trim();
    if (!texto) {
      return null;
    }
    if (texto === String(environment.PESO_COLOMBIANO_ID)) {
      return 'COP';
    }
    if (/^\d+$/.test(texto)) {
      return null;
    }
    if (/^[A-Za-z]{3}$/.test(texto)) {
      return texto.toUpperCase();
    }

    const norm = texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    if (norm.includes('DOLAR')) return 'USD';
    if (norm.includes('EURO')) return 'EUR';
    if (norm.includes('LIBRA')) return 'GBP';
    if (norm.includes('PESO')) return 'COP';
    return texto;
  }

  getValorContrato(row: any): string {
    const valorPesos = this.parsearValorNumerico(row?.valor_pesos);
    const valorMe = this.parsearValorNumerico(row?.valor_contrato_me);
    const valorFallback = this.parsearValorNumerico(
      row?.valor ?? row?.valor_contrato ?? row?.valorTotal
    );

    const usaValorMe =
      valorMe !== null && (valorPesos === null || (valorPesos === 0 && valorMe > 0));
    const num = usaValorMe ? valorMe : (valorPesos ?? valorFallback);

    if (num === null) {
      return 'Por definir';
    }

    const moneda = this.resolverMonedaExtranjera(row);
    if (usaValorMe && moneda !== 'COP') {
      const prefijo = moneda ?? 'ME';
      return `${prefijo} ${num.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
    }

    try {
      return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0,
      }).format(num);
    } catch {
      return `$ ${num.toLocaleString('es-CO')}`;
    }
  }

  getNombreUnidadEjecutora(ueId: any): string {
    if (ueId === undefined || ueId === null || ueId === '') return 'Sin asignar';
    const match = this.unidadEjecutora?.find(
      (u) => String(u.Id) === String(ueId) || String(u.Nombre) === String(ueId)
    );
    if (match) return match.Nombre;
    const texto = String(ueId).trim();
    if (texto === String(environment.UNIDADES_EJECUTORAS.RECTORIA) || texto === '1') {
      return '01 - Rectoría';
    }
    if (texto === String(environment.UNIDADES_EJECUTORAS.IDEXUD) || texto === '2') {
      return '02 - IDEXUD';
    }
    return isNaN(Number(texto)) ? texto : `Unidad ${texto}`;
  }

  getAccionesPorRolYEstado(contrato: ContratoGeneral): string[] {
    if (!this.rolActivo) {
      return [];
    }
    const estado = this.getEstadoInternoId(contrato) ?? environment.ESTADOS_INTERNOS.BORRADOR;
    const accionesSet = new Set<string>();

    let rolesAEvaluar: string[] = [];

    if (this.rolActivo === 'ABOGADO') {
      const rolesAbogado = (this.roles || []).filter((r) =>
        ['ABOGADO_CONTRATACION_RECTOR', 'ABOGADO_CONTRATACION_IDEXUD'].includes(r)
      );
      rolesAEvaluar = rolesAbogado.length > 0 ? rolesAbogado : ['ABOGADO_CONTRATACION_RECTOR'];
    } else if (this.rolActivo === 'ORDENADOR') {
      rolesAEvaluar = ['ORDENADOR_DEL_GASTO'];
    } else if (this.rolActivo === 'PROVEEDOR') {
      rolesAEvaluar = ['PROVEEDOR', 'CONTRATISTA'];
    } else if (this.rolActivo === 'SUPERVISOR') {
      rolesAEvaluar = ['SUPERVISOR'];
    } else if (this.rolActivo === 'JEFE') {
      const rolesJefe = (this.roles || []).filter((r) =>
        ['JEFE_CONTRATACION_RECTOR', 'JEFE_CONTRATACION_IDEXUD'].includes(r)
      );
      rolesAEvaluar = rolesJefe.length > 0 ? rolesJefe : ['JEFE_CONTRATACION_RECTOR'];
    }

    rolesAEvaluar.forEach((rol) => {
      const acciones = accionesPorRolYEstado[rol]?.[estado];
      if (acciones && acciones.length > 0) {
        acciones.forEach((accion: any) => accionesSet.add(accion));
      }
    });

    // En rol Abogado, garantizar edición y envío a revisión para contratos en Borrador y Rechazado
    if (this.rolActivo === 'ABOGADO') {
      if (
        estado === environment.ESTADOS_INTERNOS.BORRADOR ||
        estado === environment.ESTADOS_INTERNOS.RECHAZADO
      ) {
        accionesSet.add('Editar Contrato');
        accionesSet.add('Enviar Aprobación Jefe OC');
      }
      accionesSet.add('Ver Contrato');
      accionesSet.add('Ver Detalle');
      accionesSet.add('Ver Historial');
    }

    // En rol Jefe, para contratos por aprobar incluir Revisar Contrato
    if (this.rolActivo === 'JEFE') {
      if (
        this.esEstadoEditable(estado) &&
        esJefeDeLaUnidad(this.roles || [], Number(contrato.unidad_ejecutora_id))
      ) {
        accionesSet.add('Editar Contrato');
      }
      if (estado === environment.ESTADOS_INTERNOS.EN_REVISION_JEFE) {
        accionesSet.add('Revisar Contrato');
      }
      accionesSet.add('Ver Contrato');
      accionesSet.add('Ver Detalle');
      accionesSet.add('Ver Historial');
    }

    if (accionesSet.has('Editar Contrato') && !this.puedeEditar(contrato)) {
      accionesSet.delete('Editar Contrato');
    }

    // Fallback por defecto si no vienen configuradas por rol
    if (accionesSet.size === 0) {
      accionesSet.add('Ver Contrato');
      accionesSet.add('Ver Detalle');
      accionesSet.add('Ver Historial');
    }

    // Las acciones que cambian el estado solo se muestran si la máquina de estados de la
    // unidad ejecutora del contrato las permite a alguno de los roles del usuario.
    const eventos = eventosDisponibles(
      Number(contrato.unidad_ejecutora_id),
      estado,
      this.roles || []
    );
    return Array.from(accionesSet).filter((accion) => {
      const requeridos = ConsultaContratoComponent.EVENTOS_POR_ACCION[accion];
      return !requeridos || requeridos.some((evento) => eventos.includes(evento));
    });
  }

  private esEstadoEditable(estado: number): boolean {
    return estado === environment.ESTADOS_INTERNOS.BORRADOR || estado === environment.ESTADOS_INTERNOS.RECHAZADO;
  }

  private puedeEditar(contrato: ContratoGeneral): boolean {
    const id = Number(contrato.id);
    return puedeEditarContrato({
      roles: this.roles || [],
      personaId: this.personaSesion,
      unidadId: Number(contrato.unidad_ejecutora_id),
      creadorId: this.creadores.get(id) ?? null,
    });
  }

  private cargarCreadores(contratos: ContratoGeneral[]): void {
    if (this.rolActivo !== 'ABOGADO') return;
    const pendientes = contratos.filter(
      (c) =>
        !this.creadores.has(Number(c.id)) &&
        this.esEstadoEditable(this.getEstadoInternoId(c) ?? environment.ESTADOS_INTERNOS.BORRADOR) &&
        esAbogadoDeLaUnidad(this.roles || [], Number(c.unidad_ejecutora_id))
    );
    for (const contrato of pendientes) {
      const id = Number(contrato.id);
      const usuarioPropio = Number((contrato as { usuario_id?: number | null }).usuario_id);
      if (Number.isInteger(usuarioPropio) && usuarioPropio > 0) {
        this.creadores.set(id, usuarioPropio);
        this.cdr.markForCheck();
        continue;
      }
      this.permisoEdicion
        .creador({ id, usuario_id: (contrato as { usuario_id?: number | null }).usuario_id })
        .then((creadorId) => {
          this.creadores.set(id, creadorId);
          this.cdr.markForCheck();
        })
        .catch(() => undefined);
    }
  }

  /** Eventos de la máquina de estados que habilitan cada acción del listado. */
  private static readonly EVENTOS_POR_ACCION: { [accion: string]: Evento[] } = {
    'Enviar Aprobación Jefe OC': [EVENTOS.ENVIAR_A_JEFE],
    'Enviar Revisión Supervisor': [EVENTOS.ENVIAR_A_SUPERVISOR],
    Declinar: [EVENTOS.DECLINAR],
    'Rechazar Contrato': [EVENTOS.RECHAZAR],
    'Continuar sin Aprobación': [EVENTOS.CONTINUAR_SIN_APROBACION],
    'Tomar para Firma': [EVENTOS.TOMAR_PARA_FIRMA],
    // Los envíos cubren los estados intermedios, como APROBADO_JEFE (envío al ordenador que no
    // se completó).
    'Revisar Contrato': [
      EVENTOS.APROBAR,
      EVENTOS.REVISAR,
      EVENTOS.FIRMAR,
      EVENTOS.RECHAZAR,
      EVENTOS.ENVIAR_A_ORDENADOR,
      EVENTOS.ENVIAR_A_CONTRATISTA,
      EVENTOS.ENVIAR_A_ABOGADO,
      EVENTOS.ENVIAR_A_FIRMA_JEFE,
    ],
  };

  /** Estado interno del contrato para la máquina de estados (sin estado se trata como Borrador). */
  private estadoParaFlujo(contrato: ContratoGeneral): number {
    return this.getEstadoInternoId(contrato) ?? environment.ESTADOS_INTERNOS.BORRADOR;
  }

  /** Rol con el que el usuario actúa sobre el contrato, según su unidad ejecutora y estado. */
  private rolEnTurnoContrato(contrato: ContratoGeneral): string {
    return rolEnTurno(
      Number(contrato.unidad_ejecutora_id),
      this.estadoParaFlujo(contrato),
      this.roles || []
    );
  }

  /** Transición del evento para el rol en turno en el contrato, o `null` si no está permitida. */
  private transicionContrato(
    contrato: ContratoGeneral,
    evento: Evento
  ): { rol: string; transicion: TransicionEstado } | null {
    const rol = this.rolEnTurnoContrato(contrato);
    if (!rol) return null;
    const transicion = transicionActiva(
      Number(contrato.unidad_ejecutora_id),
      this.estadoParaFlujo(contrato),
      evento,
      rol
    );
    return transicion ? { rol, transicion } : null;
  }

  /**
   * Registra en el MID, en orden, los estados de las transiciones (el MID valida cada una con
   * la máquina de estados). El motivo va en el primero. Sin alerta genérica: informa quien llama.
   */
  private registrarTransiciones(
    contratoId: number,
    rol: string,
    transiciones: TransicionEstado[],
    motivo?: string,
    alRegistrar?: (t: TransicionEstado) => void
  ): Observable<unknown> {
    return from(transiciones).pipe(
      concatMap((t, i) => {
        const cambio: CambioEstadoContrato = {
          usuario_id: this.usuarioId || 1,
          usuario_rol: rol,
          estado_parametro_id: t.estadoGeneral,
          estado_interno_parametro_id: t.destino,
          ...(i === 0 && motivo ? { motivo } : {}),
        };
        return this.contratoMidService
          .postEstadoContrato(contratoId, cambio, 'todos')
          .pipe(tap(() => alRegistrar?.(t)));
      }),
      last()
    );
  }

  getIconoAccion(accion: string): string {
    const iconos: { [key: string]: string } = {
      'Ver Contrato': 'visibility',
      'Ver Detalle': 'article',
      'Editar Contrato': 'edit',
      'Enviar Aprobación Jefe OC': 'send',
      'Enviar Revisión Supervisor': 'send',
      'Ver Historial': 'info',
      Declinar: 'cancel',
      'Rechazar Contrato': 'undo',
      'Revisar Contrato': 'find_in_page',
      'Ver Documentos': 'my_library_books',
      'Continuar sin Aprobación': 'fast_forward',
      'Tomar para Firma': 'draw',
    };
    return iconos[accion] || 'help';
  }

  realizarAccion(contrato: ContratoGeneral, accion: string) {
    switch (accion) {
      case 'Ver Contrato':
      case 'Revisar Contrato':
      case 'Ver Documentos': {
        const docBase = this.router.url.includes('gestion-contractual')
          ? '/gestion-contractual/contratos/documentos'
          : '/contratos/documentos';
        this.router.navigate([docBase, contrato.id]);
        break;
      }
      case 'Ver Detalle': {
        const detalleBase = this.router.url.includes('gestion-contractual')
          ? '/gestion-contractual/contratos/detalle'
          : '/contratos/detalle';
        this.router.navigate([detalleBase, contrato.id]);
        break;
      }
      case 'Editar Contrato': {
        const editBase = this.router.url.includes('gestion-contractual')
          ? '/gestion-contractual/contratos/editar'
          : '/contratos/editar';
        this.router.navigate([editBase, contrato.id]);
        break;
      }
      case 'Enviar Aprobación Jefe OC':
      case 'Enviar Revisión Supervisor':
        this.abrirModalEnviarAprobacion(contrato);
        break;
      case 'Ver Historial':
        this.openModalObservaciones(contrato.id!);
        break;
      case 'Declinar':
        this.abrirModalDeclinar(contrato);
        break;
      case 'Rechazar Contrato':
        this.abrirModalRechazarContrato(contrato);
        break;
      case 'Continuar sin Aprobación':
        this.abrirModalContinuarSinAprobacion(contrato);
        break;
      case 'Tomar para Firma':
        this.tomarParaFirma(contrato);
        break;
      default:
        break;
    }
  }

  /**
   * Declina el contrato (fin del trámite) con motivo obligatorio. Reutiliza el modal de motivos
   * con la transición DECLINAR de la máquina de estados; el MID la valida al registrarla.
   */
  abrirModalDeclinar(contrato: ContratoGeneral): void {
    const permitida = this.transicionContrato(contrato, EVENTOS.DECLINAR);
    if (!permitida) {
      this.alertService.showErrorAlert(
        'No puede declinar este contrato: su rol o el estado del contrato no lo permiten.'
      );
      return;
    }
    const dialogRef = this.dialog.open(ModalMotivosRechazoComponent, {
      width: '70vw',
      data: {
        contrato_general_id: contrato.id as number,
        usuario_id: this.usuarioId || 1,
        rol: permitida.rol,
        transicion: permitida.transicion,
        textos: {
          etiqueta: 'Motivo de la declinación',
          boton: 'Declinar',
          confirmacion: '¿Está seguro(a) de declinar el contrato? El trámite termina y no se puede retomar.',
        },
      },
    });

    dialogRef.afterClosed().subscribe((res: ResultadoModalMotivos | undefined) => {
      if (!res) return;
      if (!res.rechazado) {
        this.alertService.showErrorAlert(res.mensaje || 'No fue posible declinar el contrato.');
        return;
      }
      this.marcarEstado(contrato, permitida.transicion);
      this.actualizarMetricasYAlertas();
      this.alertService.showSuccessAlert('El contrato fue declinado.');
      this.consultar(false);
    });
  }

  /**
   * Rechaza un contrato desde la vista de consulta (#456): jefe y abogado de Rectoría pueden
   * hacerlo antes de la firma del ordenador. Consulta el historial real en el servidor para
   * evitar acciones sobre pantallas desactualizadas.
   */
  abrirModalRechazarContrato(contrato: ContratoGeneral): void {
    const contratoId = contrato.id as number;
    const unidad = Number(contrato.unidad_ejecutora_id);
    this.validacionResponsables.leerEstadosContrato(contratoId).subscribe(({ actual, historial }) => {
      const estadoActual = actual ?? this.estadoParaFlujo(contrato);
      const rolesUsuario = this.roles || [];
      let rolElegido = '';
      let transicionElegida: TransicionEstado | null = null;
      for (const rol of rolesUsuario) {
        const t = transicionActiva(unidad, estadoActual, EVENTOS.RECHAZAR, rol, historial);
        if (t) {
          rolElegido = rol;
          transicionElegida = t;
          break;
        }
      }
      if (!rolElegido || !transicionElegida) {
        this.alertService.showErrorAlert(
          'No es posible rechazar este contrato en su estado actual (pudo haber sido firmado por el ordenador).'
        );
        this.consultar(false);
        return;
      }

      const dialogRef = this.dialog.open(ModalMotivosRechazoComponent, {
        width: '70vw',
        data: {
          contrato_general_id: contratoId,
          usuario_id: this.usuarioId || 1,
          rol: rolElegido,
          transicion: transicionElegida,
        },
      });

      dialogRef.afterClosed().subscribe((res: ResultadoModalMotivos | undefined) => {
        if (!res) return;
        if (!res.rechazado) {
          this.alertService.showErrorAlert(res.mensaje || 'No fue posible rechazar el contrato.');
          return;
        }
        this.marcarEstado(contrato, transicionElegida!);
        this.actualizarMetricasYAlertas();
        this.alertService.showSuccessAlert('El contrato fue rechazado.');
        this.consultar(false);
      });
    });
  }

  /**
   * El jefe no da su visto bueno, pero el contrato continúa (#437). El modal de motivos
   * registra ENVIADO_SIN_APROBACION (C6) con la decisión del jefe; luego se encadena el envío
   * a firma de las partes (C8). No pasa por APROBADO_JEFE. El MID valida cada paso.
   */
  abrirModalContinuarSinAprobacion(contrato: ContratoGeneral): void {
    const permitida = this.transicionContrato(contrato, EVENTOS.CONTINUAR_SIN_APROBACION);
    if (!permitida) {
      this.alertService.showErrorAlert(
        'Solo el jefe de contratación de Rectoría puede continuar sin aprobación un contrato en revisión.'
      );
      return;
    }
    const { rol, transicion } = permitida;
    const envio = transicionActiva(
      Number(contrato.unidad_ejecutora_id),
      transicion.destino,
      EVENTOS.ENVIAR_A_ORDENADOR,
      rol
    );
    if (!envio) return;

    const abrirMotivos = () => {
      const dialogRef = this.dialog.open(ModalMotivosRechazoComponent, {
        width: '70vw',
        data: {
          contrato_general_id: contrato.id as number,
          usuario_id: this.usuarioId || 1,
          rol,
          transicion,
          textos: {
            etiqueta: 'Motivo para continuar sin aprobación',
            boton: 'Continuar sin aprobación',
            confirmacion:
              '¿Confirma que el contrato continúa sin su aprobación? Se enviará a firma del ordenador del gasto y del contratista.',
          },
        },
      });

      dialogRef.afterClosed().subscribe((res: ResultadoModalMotivos | undefined) => {
        if (!res) return;
        if (!res.rechazado) {
          this.alertService.showErrorAlert(
            res.mensaje || 'No fue posible continuar el contrato sin aprobación.'
          );
          return;
        }
        this.marcarEstado(contrato, transicion);
        this.registrarTransiciones(contrato.id as number, rol, [envio]).subscribe({
          next: () => {
            this.marcarEstado(contrato, envio);
            this.actualizarMetricasYAlertas();
            this.alertService.showSuccessAlert(
              'El contrato continúa sin aprobación del jefe y fue enviado a firma del ordenador del gasto y del contratista.'
            );
            this.consultar(false);
          },
          error: (err: unknown) => {
            this.actualizarMetricasYAlertas();
            // C6 quedó registrado: el envío se completa desde «Revisar Contrato».
            this.alertService.showErrorAlert(
              `${motivoDelMid(err, 'No fue posible enviar el contrato a firma.')} ` +
                '(el contrato continúa sin aprobación; complete el envío desde «Revisar Contrato»)'
            );
            this.consultar(false);
          },
        });
      });
    };

    if (esFirmadoPorOrdenador(this.estadoParaFlujo(contrato))) {
      abrirMotivos();
      return;
    }

    const numeroContrato =
      contrato.numero_contrato || contrato.consecutivo_elaboracion || `ID #${contrato.id}`;
    const valRef = this.dialog.open(ModalValidacionResponsablesComponent, {
      width: '720px',
      maxWidth: '94vw',
      data: {
        modo: 'aprobacion',
        contratoId: contrato.id as number,
        numeroContrato,
        estadoInternoActual: this.estadoParaFlujo(contrato),
      },
    });
    valRef.afterClosed().subscribe((res: ModalValidacionResponsablesResultado | undefined) => {
      if (res?.confirmado) {
        abrirMotivos();
      }
    });
  }

  /**
   * Prototipo (Rectoría, firmas en paralelo): la primera parte que toma el contrato lo pasa a su
   * EN_FIRMA_ y lo bloquea para la otra hasta que cargue la minuta firmada o lo rechace. El MID
   * valida la transición: si la otra parte lo tomó antes, el contrato ya no está en
   * EN_REVISION_CONTRAPARTES y el registro se rechaza.
   */
  async tomarParaFirma(contrato: ContratoGeneral): Promise<void> {
    const permitida = this.transicionContrato(contrato, EVENTOS.TOMAR_PARA_FIRMA);
    if (!permitida) {
      this.alertService.showErrorAlert(
        'El contrato ya no está disponible para tomar: la otra parte pudo haberlo tomado.'
      );
      return;
    }
    const { rol, transicion } = permitida;
    const otraParte =
      transicion.destino === environment.ESTADOS_INTERNOS.EN_FIRMA_ORDENADOR
        ? 'el contratista'
        : 'el ordenador del gasto';
    // C9/C10: la otra parte aún no firma y queda bloqueada. C15/C16: la otra parte ya firmó.
    const primeraFirma =
      this.estadoParaFlujo(contrato) === environment.ESTADOS_INTERNOS.EN_REVISION_CONTRAPARTES;
    const confirmacion = await this.alertService.showConfirmAlert(
      primeraFirma
        ? `Al tomar el contrato para firma, ${otraParte} no podrá firmarlo hasta que usted ` +
            'cargue la minuta firmada o rechace el contrato. ¿Desea continuar?'
        : `${otraParte.charAt(0).toUpperCase()}${otraParte.slice(1)} ya firmó el contrato. ` +
            '¿Desea tomarlo para su firma?',
      'Tomar para firma'
    );
    if (!confirmacion?.isConfirmed) return;

    this.registrarTransiciones(contrato.id as number, rol, [transicion]).subscribe({
      next: () => {
        this.marcarEstado(contrato, transicion);
        this.actualizarMetricasYAlertas();
        this.alertService.showSuccessAlert(
          'Usted tomó el contrato para firma. Ingrese a «Revisar Contrato» para cargar la minuta firmada.'
        );
        this.consultar(false);
      },
      error: (err: unknown) => {
        this.alertService.showErrorAlert(
          motivoDelMid(err, 'No fue posible tomar el contrato para firma.')
        );
        this.consultar(false);
      },
    });
  }

  /**
   * El abogado(a) envía un contrato en Borrador o Rechazado: en Rectoría a revisión del jefe y en
   * IDEXUD a revisión del supervisor. El modal sigue abierto mientras se genera y registra la
   * minuta vigente y se registra el estado (enviarAprobacionJefe).
   */
  abrirModalEnviarAprobacion(contrato: ContratoGeneral): void {
    const abrirEnvio = () => {
      // IDEXUD (E2, E19): el abogado(a) envía la minuta a revisión del supervisor.
      const envioSupervisor = this.transicionContrato(contrato, EVENTOS.ENVIAR_A_SUPERVISOR);
      const dialogRef = this.dialog.open(ModalEnviarAprobacionComponent, {
        width: '640px',
        maxWidth: '92vw',
        disableClose: false,
        data: {
          contrato,
          destino: envioSupervisor ? 'supervisor' : 'jefe',
          enviar: (observacion: string) => this.enviarAprobacionJefe(contrato, observacion),
        },
      });

      dialogRef.afterClosed().subscribe((res: ModalEnviarAprobacionResultado) => {
        if (!res?.confirmado || !res.enviado) return;
        if (envioSupervisor) {
          this.marcarEstado(contrato, envioSupervisor.transicion, res.observacion);
          this.actualizarMetricasYAlertas();
          this.alertService.showSuccessAlert(
            'El contrato fue enviado para revisión del supervisor con éxito.'
          );
          return;
        }
        if (!contrato.estados) {
          contrato.estados = {};
        }
        contrato.estados.estado_interno_parametro_id =
          environment.ESTADOS_INTERNOS.EN_REVISION_JEFE;
        contrato.estados.nombre_estado = 'Por aprobar';
        if (res.observacion) {
          contrato.observaciones = res.observacion;
        }
        this.actualizarMetricasYAlertas();
        this.alertService.showSuccessAlert(
          'El contrato fue enviado para aprobación de la Jefatura con éxito.'
        );
      });
    };

    if (esFirmadoPorOrdenador(this.estadoParaFlujo(contrato))) {
      abrirEnvio();
      return;
    }

    // Punto 3 (#456): antes de enviar a revisión, validar ordenador y supervisor; si cancela, ofrecer editar.
    const numeroContrato =
      contrato.numero_contrato || contrato.consecutivo_elaboracion || `ID #${contrato.id}`;
    const validacionRef = this.dialog.open(ModalValidacionResponsablesComponent, {
      width: '720px',
      maxWidth: '94vw',
      data: {
        modo: 'envio_revision',
        contratoId: contrato.id as number,
        numeroContrato,
        estadoInternoActual: this.estadoParaFlujo(contrato),
      },
    });
    validacionRef.afterClosed().subscribe(async (res: ModalValidacionResponsablesResultado | undefined) => {
      if (res?.confirmado) {
        abrirEnvio();
        return;
      }
      const deseaEditar = await this.alertService.showConfirmAlert(
        '¿Desea editar el contrato para revisar o actualizar el ordenador del gasto y/o los supervisores?',
        'Editar contrato'
      );
      if (deseaEditar?.isConfirmed) {
        this.realizarAccion(contrato, 'Editar Contrato');
      }
    });
  }

  /**
   * Envía el contrato a revisión (Rectoría: al jefe; IDEXUD: al supervisor): primero la
   * minuta vigente (se genera, se sube, se registra y se desactivan las anteriores;
   * decisión del líder técnico, #405) y solo entonces el cambio de estado. Si la minuta
   * falla, el contrato no se envía. Los errores llegan al modal con el `mensaje` para el
   * usuario; aquí no se lanzan alertas porque quedarían detrás del diálogo.
   */
  enviarAprobacionJefe(contrato: ContratoGeneral, observacion: string): Observable<void> {
    const contratoId = contrato.id as number;
    const usuarioId = this.usuarioId || 1;

    // El rol y el estado destino salen de la máquina de estados de la unidad del contrato.
    // Se valida antes de generar la minuta para no registrar documentos de un envío no permitido.
    const permitida =
      this.transicionContrato(contrato, EVENTOS.ENVIAR_A_JEFE) ??
      this.transicionContrato(contrato, EVENTOS.ENVIAR_A_SUPERVISOR);
    if (!permitida) {
      return throwError(() => ({
        mensaje:
          'No puede enviar este contrato a revisión: su rol o el estado del contrato no lo permiten.',
      }));
    }
    const { rol: rolUsuario, transicion } = permitida;
    const motivo =
      observacion ||
      (transicion.evento === EVENTOS.ENVIAR_A_SUPERVISOR
        ? 'Envío a revisión del supervisor'
        : 'Envío a revisión y aprobación de Jefatura');

    return this.amparosRequeridos.motivoBloqueo(contratoId).pipe(
      switchMap((bloqueo) =>
        bloqueo
          ? throwError(() => ({ mensaje: bloqueo }))
          : this.minutaDocumentoService.registrarMinutaVigente(contratoId, usuarioId, rolUsuario).pipe(
              catchError((error: unknown) =>
                throwError(() => ({
                  mensaje: `${MENSAJES_MINUTA.envioBloqueado} ${mensajeDeErrorMinuta(error)}`,
                }))
              )
            )
      ),
      switchMap(() =>
        this.registrarTransiciones(contratoId, rolUsuario, [transicion], motivo).pipe(
          catchError((err: unknown) => {
            console.error('Error al persistir estado en backend:', err);
            return throwError(() => ({
              mensaje: motivoDelMid(err, 'No fue posible enviar el contrato para aprobación.'),
            }));
          })
        )
      ),
      map(() => undefined)
    );
  }

  abrirModalAprobacionMasiva(): void {
    if (this.rolActivo !== 'JEFE') return;
    const seleccionados = [...this.seleccionContratos.selected];
    if (seleccionados.length === 0) return;

    const dialogRef = this.dialog.open(ModalAprobacionMasivaComponent, {
      width: '1040px',
      maxWidth: '96vw',
      disableClose: false,
      data: { contratos: seleccionados },
    });

    dialogRef.afterClosed().subscribe((res: ModalAprobacionMasivaResultado) => {
      if (!res?.confirmado) return;
      const motivo = res.observacion || 'Aprobación oficial con VoBo de Jefatura';
      // Por contrato, la aprobación del jefe y el envío encadenado (C4+C6 / E4+E6).
      const plan = seleccionados.map((c) => {
        const rol = this.rolEnTurnoContrato(c);
        const unidad = Number(c.unidad_ejecutora_id);
        const estado = this.estadoParaFlujo(c);
        // Si el paso exige cargar un archivo (la firma del jefe de IDEXUD, E16), no se registra
        // en bloque: sin la minuta firmada el contrato quedaría cerrado sin su firma.
        const exigeArchivo = Boolean(textosMensaje[unidad]?.[rol]?.[estado]?.requiereArchivo);
        const pasos = rol && !exigeArchivo ? pasosDeAprobacion(unidad, estado, rol) : [];
        return {
          contrato: c,
          rol,
          transiciones: pasos,
          motivo,
          observacion: res.observacion,
          exclusion: exigeArchivo
            ? 'requiere cargar la minuta firmada; apruébelo desde «Revisar Contrato»'
            : undefined,
        };
      });
      this.ejecutarMasiva(plan, {
        exito: (n) => `Se ha registrado el VoBo oficial para ${n} contrato(s) satisfactoriamente.`,
        error: 'No fue posible aprobar el contrato',
      });
    });
  }

  abrirModalRechazoMasivo(): void {
    if (this.rolActivo !== 'JEFE') return;
    const seleccionados = [...this.seleccionContratos.selected];
    if (seleccionados.length === 0) return;

    const dialogRef = this.dialog.open(ModalRechazoMasivoComponent, {
      width: '720px',
      maxWidth: '92vw',
      disableClose: false,
      data: { contratos: seleccionados },
    });

    dialogRef.afterClosed().subscribe((res: ModalRechazoMasivoResultado) => {
      if (!res?.confirmado) return;
      const plan = seleccionados.map((c) => {
        const motivo =
          (res.tipoObservacion === 'individual' &&
            res.motivosPorContrato &&
            c.id &&
            res.motivosPorContrato[c.id]?.trim()) ||
          res.motivoGeneral?.trim() ||
          res.motivo?.trim() ||
          'Rechazo de contrato por Jefatura';
        const permitida = this.transicionContrato(c, EVENTOS.RECHAZAR);
        return {
          contrato: c,
          rol: permitida?.rol ?? '',
          transiciones: permitida ? [permitida.transicion] : [],
          motivo,
          observacion: motivo,
        };
      });
      this.ejecutarMasiva(plan, {
        exito: (n) => `Se devolvieron ${n} contrato(s) con las observaciones de rechazo.`,
        error: 'No fue posible rechazar el contrato',
      });
    });
  }

  /** Refleja en el listado el estado registrado, mientras se recarga la consulta. */
  private marcarEstado(
    contrato: ContratoGeneral,
    transicion: TransicionEstado,
    observacion?: string
  ): void {
    if (!contrato.estados) contrato.estados = {};
    contrato.estados.estado_interno_parametro_id = transicion.destino;
    contrato.estados.estado_parametro_id = transicion.estadoGeneral;
    // Los nombres que trajo la consulta son del estado anterior: se vuelven a calcular.
    contrato.estados.estado_parametro = undefined;
    contrato.estados.nombre_estado = undefined;
    contrato.estados.nombre_estado = this.getEstadoNombre(contrato);
    if (observacion) contrato.observaciones = observacion;
  }

  /**
   * Acción masiva: excluye los contratos cuya transición no permite la máquina de estados,
   * registra los demás uno a uno en el MID e informa el resultado real de cada contrato.
   */
  private ejecutarMasiva(
    plan: Array<{
      contrato: ContratoGeneral;
      rol: string;
      transiciones: TransicionEstado[];
      motivo: string;
      observacion?: string;
      /** Por qué se excluye el contrato, si no es porque la máquina de estados no lo permite. */
      exclusion?: string;
    }>,
    textos: { exito: (n: number) => string; error: string }
  ): void {
    const permitidos = plan.filter((p) => p.transiciones.length > 0);
    const excluidos = plan.filter((p) => p.transiciones.length === 0);
    const etiqueta = (c: ContratoGeneral) =>
      c.numero_contrato || c.consecutivo_elaboracion || `id ${c.id}`;

    from(permitidos)
      .pipe(
        concatMap((p) => {
          let registrada: TransicionEstado | undefined;
          return this.registrarTransiciones(
            p.contrato.id as number,
            p.rol,
            p.transiciones,
            p.motivo,
            (t) => (registrada = t)
          ).pipe(
            map(() => {
              const final = p.transiciones[p.transiciones.length - 1];
              this.marcarEstado(p.contrato, final, p.observacion);
              return { contrato: p.contrato, motivo: '' };
            }),
            catchError((err: unknown) => {
              const motivo = motivoDelMid(err, textos.error);
              // Si el primer paso quedó registrado, el contrato ya cambió de estado: se avisa
              // que el siguiente se completa desde «Revisar Contrato».
              return of({
                contrato: p.contrato,
                motivo: registrada
                  ? `${motivo} (el primer paso quedó registrado; complételo desde «Revisar Contrato»)`
                  : motivo,
              });
            })
          );
        }),
        toArray()
      )
      .subscribe((resultados) => {
        const exitosos = resultados.filter((r) => !r.motivo);
        const fallidos = resultados.filter((r) => r.motivo);
        this.seleccionContratos.clear();
        this.actualizarMetricasYAlertas();
        this.consultar(false);

        if (fallidos.length === 0 && excluidos.length === 0) {
          this.alertService.showSuccessAlert(textos.exito(exitosos.length));
          return;
        }
        const lineas = [
          ...fallidos.map((r) => `${etiqueta(r.contrato)}: ${r.motivo}`),
          ...excluidos.map(
            (p) =>
              `${etiqueta(p.contrato)}: ${
                p.exclusion ?? 'la acción no está permitida en su estado o unidad ejecutora'
              }`
          ),
        ];
        this.alertService.showErrorAlert(
          `Se procesaron ${exitosos.length} de ${plan.length} contrato(s). ${lineas.join('. ')}.`,
          'Resultado de la acción masiva'
        );
      });
  }

  openModalObservaciones(idContrato: number): void {
    this.dialog.open(ModalObservacionesComponent, {
      width: '70vw',
      maxHeight: '35vw',
      data: { idContrato },
    });
  }

  cambiarPagina(event: PageEvent) {
    this.seleccionContratos.clear();
    this.paginaActual = event.pageIndex;
    this.tamanioPagina = event.pageSize;
    this.consultar(false);
  }

  consultar(resetPage: boolean = true) {
    this.seleccionContratos.clear();
    if (!this.rolActivo || (this.rolActivo === 'PROVEEDOR' && !this.documentoUsuario)) {
      this.isLoading = false;
      this.dataSource.data = [];
      this.totalRegistros = 0;
      this.actualizarMetricasYAlertas();
      return;
    }
    if (resetPage) {
      if (this.paginator) {
        this.paginator.firstPage();
      }
      this.paginaActual = 0;
    }

    this.isLoading = true;
    const params = {
      ...this.prepararParametros(),
      limit: this.tamanioPagina,
      offset: this.paginaActual * this.tamanioPagina,
    };

    this.contratoMidService.getContratos(params).subscribe({
      next: (response) => {
        if (response && response.Success && (response.Status === 200 || response.Status == '200')) {
          this.dataSource.data = response.Data || [];
          this.totalRegistros = response.Metadata?.total || (response.Data ? response.Data.length : 0);
          this.actualizarMetricasYAlertas();
          this.cargarCreadores(this.dataSource.data);
        } else if (response && response.Data && Array.isArray(response.Data)) {
          this.dataSource.data = response.Data;
          this.totalRegistros = response.Metadata?.total ?? response.Data.length;
          this.actualizarMetricasYAlertas();
          this.cargarCreadores(this.dataSource.data);
        } else if (Array.isArray(response)) {
          this.dataSource.data = response;
          this.totalRegistros = response.length;
          this.actualizarMetricasYAlertas();
          this.cargarCreadores(this.dataSource.data);
        } else {
          this.dataSource.data = [];
          this.totalRegistros = 0;
          this.actualizarMetricasYAlertas();
        }
      },
      error: async () => {
        this.isLoading = false;
        this.dataSource.data = [];
        this.totalRegistros = 0;
        this.actualizarMetricasYAlertas();
        await this.alertService.showErrorAlert('Error al consultar contratos');
      },
      complete: () => {
        this.isLoading = false;
      },
    });
  }

  private actualizarMetricasYAlertas(): void {
    const data = this.dataSource.data || [];

    let countPorSuscribir = 0;
    let countSuscrito = 0;
    let countLegalizado = 0;
    let countEjecucion = 0;
    let countDeclinado = 0;

    data.forEach((c) => {
      const cls = this.getEstadoBadgeClass(c);
      if (cls === 'status-suscribir') countPorSuscribir++;
      else if (cls === 'status-suscrito') countSuscrito++;
      else if (cls === 'status-legalizado') countLegalizado++;
      else if (cls === 'status-ejecucion') countEjecucion++;
      else if (cls === 'status-declinado') countDeclinado++;
    });

    // Pestañas
    this.pestanasEstados.forEach((p) => {
      if (p.nombre === 'Todos') p.count = this.totalRegistros;
      else if (p.nombre === 'Por suscribir') p.count = countPorSuscribir;
      else if (p.nombre === 'Suscrito') p.count = countSuscrito;
      else if (p.nombre === 'Declinado') p.count = countDeclinado;
      else if (p.nombre === 'Legalizado') p.count = countLegalizado;
      else if (p.nombre === 'En ejecución') p.count = countEjecucion;
    });
  }

  limpiarFiltros() {
    this.vigenciaSeleccionada = new Date().getFullYear().toString();
    this.form.reset({
      vigencia: this.vigenciaSeleccionada,
    });
    this.estadoTabActivo = '';
    this.paginaActual = 0;
    if (this.paginator) {
      this.paginator.firstPage();
    }
    this.consultar();
  }

  toggleFiltros(): void {
    this.filtrosExpandidos = !this.filtrosExpandidos;
  }

  hayFiltrosActivos(): boolean {
    const v = this.form.value;
    return Boolean(
      (this.vigenciaSeleccionada && this.vigenciaSeleccionada !== '') ||
      v.vigencia ||
      v.unidadEjecutora ||
      v.tipoContratoId ||
      v.tipoPersona ||
      v.numeroElaboracion ||
      v.numeroContrato ||
      v.contratista ||
      v.fechaDesde ||
      v.fechaHasta
    );
  }

  getResumenFiltrosActivos(): string {
    const v = this.form.value;
    const activos: string[] = [];

    const vig = v.vigencia || this.vigenciaSeleccionada;
    if (vig) activos.push(`Vigencia: ${vig}`);
    if (v.unidadEjecutora) {
      const ue = this.unidadEjecutora.find((u) => String(u.Id) === String(v.unidadEjecutora));
      activos.push(`UE: ${ue?.Nombre || v.unidadEjecutora}`);
    }
    if (v.tipoContratoId) {
      const tc = this.tipoContratoId.find((t) => String(t.Id) === String(v.tipoContratoId));
      activos.push(`Tipo: ${tc?.Nombre || v.tipoContratoId}`);
    }
    if (v.contratista) activos.push(`Contratista: ${v.contratista}`);
    if (v.numeroContrato) activos.push(`No: ${v.numeroContrato}`);

    if (activos.length === 0) {
      return 'Haga clic para desplegar filtros por vigencia, unidad ejecutora, fechas o contratista';
    }
    return `${activos.length} filtro(s) activo(s): ${activos.join(' • ')}`;
  }

  private prepararParametros() {
    const formValues = this.form.value;
    const params: any = {
      limit: this.tamanioPagina,
      offset: this.paginaActual * this.tamanioPagina,
    };

    if (formValues.unidadEjecutora && formValues.unidadEjecutora.toString().trim() !== '') {
      params.unidad_ejecutora_id = formValues.unidadEjecutora;
    }

    const vigenciaVal = (formValues.vigencia || this.vigenciaSeleccionada || '').toString().trim();
    if (vigenciaVal !== '') {
      params.vigencia = vigenciaVal;
    }

    if (formValues.tipoContratoId && formValues.tipoContratoId.toString().trim() !== '') {
      params.tipoContratoId = formValues.tipoContratoId;
    }
    if (formValues.tipoPersona && formValues.tipoPersona.toString().trim() !== '') {
      params.contratista = params.contratista || {};
      params.contratista.tipo_persona_id = formValues.tipoPersona;
    }
    if (formValues.contratista && formValues.contratista.toString().trim() !== '') {
      params.contratista = params.contratista || {};
      params.contratista.numero_documento = formValues.contratista;
    }
    if (this.rolActivo === 'PROVEEDOR' && this.documentoUsuario) {
      params.contratista = params.contratista || {};
      params.contratista.numero_documento = this.documentoUsuario;
    }
    if (formValues.numeroElaboracion && formValues.numeroElaboracion.toString().trim() !== '') {
      params.numeroElaboracion = formValues.numeroElaboracion;
    }
    if (formValues.numeroContrato && formValues.numeroContrato.toString().trim() !== '') {
      params.id = formValues.numeroContrato;
    }

    const estadoParam = (this.estadoTabActivo || formValues.estado || '').toString().trim();
    if (estadoParam !== '') {
      let estadoId: number | null = null;
      if (!isNaN(Number(estadoParam))) {
        estadoId = Number(estadoParam);
      } else {
        const encontrado = this.estado.find(
          (e) => e.Nombre?.toLowerCase() === estadoParam.toLowerCase()
        );
        if (encontrado) {
          estadoId = Number(encontrado.Id);
        } else {
          const mapaEstados: { [key: string]: number } = {
            'por suscribir': environment.ESTADOS_GENERALES?.POR_SUSCRIBIR || 6773,
            'suscrito': environment.ESTADOS_GENERALES?.SUSCRITO || 6774,
            'declinado': environment.ESTADOS_GENERALES?.DECLINADO || 6775,
            'legalizado': environment.ESTADOS_GENERALES?.LEGALIZADO || 6776,
            'en ejecución': environment.ESTADOS_GENERALES?.EN_EJECUCION || 6777,
            'en ejecucion': environment.ESTADOS_GENERALES?.EN_EJECUCION || 6777,
          };
          estadoId = mapaEstados[estadoParam.toLowerCase()] || null;
        }
      }

      if (estadoId !== null && !isNaN(estadoId)) {
        params.estados = params.estados || {};
        params.estados.estado_parametro_id = estadoId;
      }
    }

    if (formValues.fechaDesde || formValues.fechaHasta) {
      params.fechaCreacion = {};

      if (formValues.fechaDesde) {
        params.fechaCreacion.start = new Date(formValues.fechaDesde)
          .toISOString()
          .split('T')[0];
      }

      if (formValues.fechaHasta) {
        params.fechaCreacion.end = new Date(formValues.fechaHasta)
          .toISOString()
          .split('T')[0];
      }
    }
    return params;
  }

  private async loadInitialData(): Promise<void> {
    return this.parametrosService
      .getParametrosPorTipo(this.tiposParametrosRequeridos)
      .then((data: Record<number, ParametroResponse[]>) => {
        this.unidadEjecutora = data[environment.UNIDAD_EJECUTORA_ID] || [];
        this.vigencia = (data[environment.VIGENCIA_ID] || []).sort((a, b) =>
          (b.Nombre || '').localeCompare(a.Nombre || '')
        );
        this.tipoContratoId = data[environment.TIPO_CONTRATO_ID] || [];
        this.tipoPersona = data[environment.TIPO_PERSONA_ID] || [];
        this.estado = data[environment.TIPO_ESTADO_ID] || [];
      })
      .catch((error: any) => {
        this.handleError(error);
      });
  }

  private handleError(error: any): void {
    this.alertService.showErrorAlert(
      'Ocurrió un error al cargar los datos iniciales',
      'Error al cargar los datos iniciales'
    );
  }
}
