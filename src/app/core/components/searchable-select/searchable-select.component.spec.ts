import { SimpleChange } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { SearchableSelectComponent } from './searchable-select.component';

describe('SearchableSelectComponent', () => {
  const opciones = [
    { Id: 1, Nombre: 'Primera' },
    { Id: 2, Nombre: 'Segunda' },
  ];

  function crear(soloLectura: boolean, control: FormControl) {
    const componente = new SearchableSelectComponent();
    componente.control = control;
    componente.soloLectura = soloLectura;
    return componente;
  }

  function recibirOpciones(componente: SearchableSelectComponent, items: typeof opciones) {
    componente.items = items;
    componente.ngOnChanges({ items: new SimpleChange(undefined, items, false) });
  }

  it('sin soloLectura habilita el control cuando llegan varias opciones', () => {
    const control = new FormControl<number | null>({ value: 2, disabled: true });
    recibirOpciones(crear(false, control), opciones);
    expect(control.enabled).toBe(true);
  });

  it('en soloLectura las opciones que llegan no reactivan el control', () => {
    const control = new FormControl<number | null>({ value: 2, disabled: true });
    recibirOpciones(crear(true, control), opciones);
    expect(control.disabled).toBe(true);
    expect(control.value).toBe(2);
  });

  it('en soloLectura una única opción no reemplaza el valor guardado', () => {
    const control = new FormControl<number | null>({ value: 9, disabled: true });
    recibirOpciones(crear(true, control), [opciones[0]]);
    expect(control.value).toBe(9);
    expect(control.disabled).toBe(true);
  });

  it('al activar soloLectura deshabilita el control', () => {
    const control = new FormControl<number | null>(2);
    const componente = crear(true, control);
    componente.ngOnChanges({ soloLectura: new SimpleChange(false, true, false) });
    expect(control.disabled).toBe(true);
  });

  describe('sin opciones (#450)', () => {
    function crearCon(control: FormControl, opciones: { required?: boolean; disabled?: boolean } = {}) {
      const componente = crear(false, control);
      if (opciones.required) componente.required = true;
      if (opciones.disabled) componente.disabled = true;
      return componente;
    }

    it('un obligatorio sin opciones queda habilitado e invalida el formulario', () => {
      const control = new FormControl<number | null>(null, Validators.required);
      const formulario = new FormGroup({ tipologia: control });
      const componente = crearCon(control);
      recibirOpciones(componente, []);
      expect(control.enabled).toBe(true);
      expect(formulario.valid).toBe(false);
      expect(componente.sinOpciones).toBe(true);
    });

    it('con required en el input (sin validador en el control) tampoco se deshabilita', () => {
      const control = new FormControl<number | null>(null);
      const componente = crearCon(control, { required: true });
      recibirOpciones(componente, []);
      expect(control.enabled).toBe(true);
      expect(componente.sinOpciones).toBe(true);
    });

    it('un opcional sin opciones queda deshabilitado y el formulario sigue válido', () => {
      const control = new FormControl<number | null>(null);
      const formulario = new FormGroup({ cdp: control, valor: new FormControl('1000') });
      const componente = crearCon(control);
      recibirOpciones(componente, []);
      expect(control.disabled).toBe(true);
      expect(formulario.valid).toBe(true);
      expect(componente.sinOpciones).toBe(false);
    });

    it('si las opciones llegan después se puede elegir una y el formulario queda válido', () => {
      const control = new FormControl<number | null>(null, Validators.required);
      const formulario = new FormGroup({ tipologia: control });
      const componente = crearCon(control);
      recibirOpciones(componente, []);
      recibirOpciones(componente, opciones);
      expect(control.enabled).toBe(true);
      expect(componente.sinOpciones).toBe(false);
      control.setValue(2);
      expect(formulario.valid).toBe(true);
    });

    it('en edición conserva el valor guardado mientras llegan las opciones', () => {
      const control = new FormControl<number | null>(7, Validators.required);
      const componente = crearCon(control);
      recibirOpciones(componente, []);
      expect(control.value).toBe(7);
      expect(control.valid).toBe(true);
    });

    it('en solo lectura un obligatorio sin opciones sigue deshabilitado', () => {
      const control = new FormControl<number | null>(null, Validators.required);
      const componente = crear(true, control);
      recibirOpciones(componente, []);
      expect(control.disabled).toBe(true);
      expect(componente.sinOpciones).toBe(false);
    });

    it('deshabilitado a propósito por el padre sigue deshabilitado aunque sea obligatorio', () => {
      const control = new FormControl<number | null>(null, Validators.required);
      const componente = crearCon(control, { disabled: true });
      recibirOpciones(componente, []);
      expect(control.disabled).toBe(true);
      expect(componente.sinOpciones).toBe(false);
    });

    it('con una sola opción la elige y la deja deshabilitada, como antes', () => {
      const control = new FormControl<number | null>(null, Validators.required);
      recibirOpciones(crearCon(control), [opciones[0]]);
      expect(control.value).toBe(1);
      expect(control.disabled).toBe(true);
    });
  });
});
