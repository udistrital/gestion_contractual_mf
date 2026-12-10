import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { finalize } from 'rxjs/operators';
import { TableroDatosService } from 'src/app/services/tablero-datos.service';
import {
  ContratoTablero,
  ESTADOS_TABLERO,
  EtapaInterna,
} from '../../../types/tablero.models';
import { etapasDelEstado, etapasInternas } from '../../../utils/tablero.utils';

export interface DatosModalEtapas {
  contrato: ContratoTablero;
}

// Estado general al que pasa el contrato al completar las etapas internas
const SIGUIENTE_ESTADO: Partial<Record<string, string>> = {
  porSuscribir: 'Suscrito',
  suscrito: 'Legalizado',
};

// Etapas internas del estado general del contrato: las recorridas con la fecha en que
// entró a cada una, la actual y las que le faltan para pasar al siguiente estado general.
@Component({
  selector: 'app-modal-etapas-contrato',
  templateUrl: './modal-etapas-contrato.component.html',
  styleUrls: ['../tablero-tokens.css', './modal-etapas-contrato.component.css'],
  standalone: false,
})
export class ModalEtapasContratoComponent implements OnInit {
  private readonly datos = inject(TableroDatosService);
  readonly contrato = inject<DatosModalEtapas>(MAT_DIALOG_DATA).contrato;

  readonly estado =
    ESTADOS_TABLERO.find((e) => e.clave === this.contrato.estado) ?? null;
  readonly siguiente = SIGUIENTE_ESTADO[this.contrato.estado ?? ''] ?? null;

  readonly cargando = signal(false);
  readonly error = signal(false);
  readonly etapas = signal<EtapaInterna[]>([]);
  readonly actual = computed(
    () => this.etapas().find((e) => e.situacion === 'actual') ?? null,
  );
  readonly pendientes = computed(
    () => this.etapas().filter((e) => e.situacion === 'pendiente').length,
  );

  ngOnInit(): void {
    if (!etapasDelEstado(this.contrato.unidadId, this.contrato.estado).length)
      return;
    this.cargando.set(true);
    this.datos
      .historialEstados(this.contrato.id)
      .pipe(finalize(() => this.cargando.set(false)))
      .subscribe({
        next: (historial) =>
          this.etapas.set(etapasInternas(this.contrato, historial)),
        error: () => this.error.set(true),
      });
  }
}
