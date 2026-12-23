import { Component, Input, OnInit, OnDestroy, OnChanges, SimpleChanges } from '@angular/core';
import {AbstractControl, FormControl, Validators} from '@angular/forms';
import { Subject } from 'rxjs';
import { startWith, takeUntil } from 'rxjs/operators';
import {CDPItem, DependenciaItem, NestedItem, ParametroResponse, SimpleItem} from "../../../types/types";

export type ItemType = SimpleItem | NestedItem | DependenciaItem | ParametroResponse | CDPItem;

@Component({
    selector: 'app-searchable-select',
    templateUrl: './searchable-select.component.html',
    styleUrls: ['./searchable-select.component.scss'],
    standalone: false,
})
export class SearchableSelectComponent implements OnInit, OnDestroy, OnChanges {
  @Input() label: string = '';
  @Input() icon: string = '';
  @Input() required: boolean = false;

  /** Deshabilitado a propósito por el componente padre. */
  private deshabilitadoExplicito = false;

  @Input() set disabled(value: boolean) {
    this.deshabilitadoExplicito = !!value;
    if (value) {
      this.controlValue.disable({emitEvent: false});
    } else {
      this.controlValue.enable({emitEvent: false});
    }
  }

  /**
   * Solo lectura (modo visualización): el control queda deshabilitado y las
   * opciones que lleguen después no lo reactivan ni cambian el valor guardado.
   */
  @Input() soloLectura: boolean = false;

  private _items: ItemType[] = [];
  @Input() set items(value: ItemType[]) {
    this._items = value || [];
    if (this.searchCtrl) {
      this.updateFilteredItems();
    }
  }
  get items(): ItemType[] {
    return this._filteredItems;
  }

  @Input() set control(value: AbstractControl | null) {
    if (value) {
      this.controlValue = value as FormControl;
      if (this.disabled) {
        this.controlValue.disable({emitEvent: false});
      }
      this.subscribeToValueChanges();
    }
  }

  controlValue: FormControl = new FormControl({
    value: null,
    disabled: this.disabled
  });

  searchCtrl = new FormControl('');
  private _filteredItems: ItemType[] = [];
  private destroy$ = new Subject<void>();
  selectedItem: ItemType | null = null;

  ngOnInit() {
    this.searchCtrl.valueChanges
      .pipe(startWith(''), takeUntil(this.destroy$))
      .subscribe(() => {
        this.updateFilteredItems();
      });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['items'] || (changes['soloLectura'] && this.soloLectura)) {
      this.handleItemsChange();
    }
  }

  private handleItemsChange() {
    if (this.soloLectura) {
      this.controlValue.disable({emitEvent: false});
    } else if (this._items && this._items.length === 1 && !this.disabled) {
      this.selectedItem = this._items[0];
      this.controlValue.setValue(this.getValue(this._items[0]));
      this.controlValue.disable({emitEvent: false});
    } else if (!this._items?.length) {
      // Un control deshabilitado no cuenta en la validez del formulario: si es obligatorio
      // se deja habilitado para que, sin opciones, el formulario siga siendo inválido.
      if (this.esObligatorio() && !this.deshabilitadoExplicito) {
        this.controlValue.enable({emitEvent: false});
      } else {
        this.controlValue.disable({emitEvent: false});
      }
    } else {
      this.controlValue.enable({emitEvent: false});
    }
  }

  /** Obligatorio y sin opciones para elegir (fuera de solo lectura). */
  get sinOpciones(): boolean {
    return !this.soloLectura && !this.deshabilitadoExplicito && !this._items?.length && this.esObligatorio();
  }

  private esObligatorio(): boolean {
    return this.required || this.controlValue.hasValidator(Validators.required);
  }

  private subscribeToValueChanges() {
    this.controlValue.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.updateFilteredItems();
      });
  }

  private updateFilteredItems() {
    const search = this.searchCtrl.value?.toLowerCase() || '';
    this._filteredItems = this._items.filter((item) => {
      if (!item) return false;
      if (!search) return true;
      const nombre = this.getDisplayName(item);
      return nombre.toLowerCase().includes(search);
    });
  }

  getValue(item: ItemType): string | number {
    if (this.isNestedItem(item)) {
      return item.LugarHijoId.Id;
    } else if (this.isDependenciaItem(item)) {
      return item.id;
    } else {
      return item.Id;
    }
  }

  getDisplayName(item: ItemType): string {
    if (this.isNestedItem(item)) {
      return item.LugarHijoId.Nombre;
    } else if (this.isDependenciaItem(item)) {
      return item.nombre;
    } else {
      return item.Nombre;
    }
  }

  isNestedItem(item: ItemType): item is NestedItem {
    return 'LugarHijoId' in item;
  }

  isDependenciaItem(item: ItemType): item is DependenciaItem {
    return 'nombre' in item && !('Nombre' in item);
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
