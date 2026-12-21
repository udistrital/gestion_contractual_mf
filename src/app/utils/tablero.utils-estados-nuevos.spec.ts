import { environment } from 'src/environments/environment';
import { alertaDe, etapasDelEstado, etapasInternas } from './tablero.utils';
import { contratoPrueba } from '../testing/contratos-prueba';
import { NOMBRES_ESTADOS_INTERNOS, idEstadoInterno } from '../types/tablero.models';

// Sin simular ids: los estados nuevos siguen en 0 en environment y el tablero los
// contempla con un id provisional.
const EI = environment.ESTADOS_INTERNOS;
const { RECTORIA, IDEXUD } = environment.UNIDADES_EJECUTORAS;
const hoy = new Date(2026, 9, 20);
const id = idEstadoInterno;
const situaciones = (c: ReturnType<typeof contratoPrueba>) =>
  etapasInternas(c, []).map((e) => [e.nombre, e.situacion]);

describe('tablero.utils con estados internos que aún no tienen id en Parámetros', () => {
  it('los estados sin id reciben un id provisional único y conservan su nombre', () => {
    const nuevos = ['EN_REVISION_SUPERVISOR', 'APROBADO_SUPERVISOR', 'EN_REVISION_ABOGADO', 'APROBADO_ABOGADO',
      'FIRMADO_JEFE'] as const;
    // Sin id en Parámetros: en 0 en environment (matriz IDEXUD v5)
    nuevos.forEach((clave) => expect((EI as Record<string, number>)[clave] || 0).toBe(0));
    const ids = nuevos.map(id);
    expect(new Set(ids).size).toBe(nuevos.length);
    ids.forEach((i) => expect(i).toBeLessThan(0));
    expect(NOMBRES_ESTADOS_INTERNOS[id('APROBADO_SUPERVISOR')]).toBe('Aprobado por el supervisor');
    expect(id('BORRADOR')).toBe(EI.BORRADOR);
  });

  it('IDEXUD arma sus etapas completas aunque los estados nuevos sigan en 0', () => {
    expect(etapasDelEstado(IDEXUD, 'porSuscribir').map((i) => NOMBRES_ESTADOS_INTERNOS[i])).toEqual([
      'Borrador',
      'En revisión del supervisor',
      'Aprobado por el supervisor',
      'En firma del contratista',
      'Firmado por el contratista',
    ]);
    expect(etapasDelEstado(IDEXUD, 'suscrito').map((i) => NOMBRES_ESTADOS_INTERNOS[i])).toEqual([
      'En revisión del supervisor',
      'Aprobado por el supervisor',
      'En revisión del abogado(a)',
      'Aprobado por el abogado(a)',
      'En revisión del jefe',
      'Firmado por el jefe',
      'Minuta aprobada',
    ]);
  });

  it('Rectoría: enviado sin aprobación alerta con su nombre y ocupa Aprobado por el jefe', () => {
    const c = contratoPrueba({ estado: 'porSuscribir', unidadId: RECTORIA, estadoInternoId: id('ENVIADO_SIN_APROBACION'), diasEnEstadoInterno: 4 });
    expect(alertaDe(c, hoy)?.texto).toBe('Lleva 4 días en Enviado sin aprobación · Por suscribir');
    expect(situaciones(c)).toEqual([
      ['Borrador', 'completada'],
      ['En revisión del jefe', 'completada'],
      ['Enviado sin aprobación', 'actual'],
    ]);
  });

  it('Rectoría: en revisión de las partes alerta y es la primera etapa de Suscrito', () => {
    const c = contratoPrueba({ estado: 'suscrito', unidadId: RECTORIA, estadoInternoId: id('EN_REVISION_CONTRAPARTES'), diasEnEstadoInterno: 4 });
    expect(alertaDe(c, hoy)?.texto).toBe('Lleva 4 días en En revisión de las partes · Suscrito');
    expect(situaciones(c).map(([, s]) => s)).toEqual(['actual', 'pendiente', 'pendiente', 'pendiente', 'pendiente', 'pendiente']);
  });

  it('IDEXUD: en revisión del supervisor alerta y es la primera etapa de Suscrito tras la firma', () => {
    const c = contratoPrueba({ estado: 'suscrito', unidadId: IDEXUD, estadoInternoId: id('EN_REVISION_SUPERVISOR'), diasEnEstadoInterno: 6 });
    expect(alertaDe(c, hoy)).toMatchObject({ prioridad: 'alta', texto: 'Lleva 6 días en En revisión del supervisor · Suscrito' });
    expect(situaciones(c).map(([, s]) => s)).toEqual(['actual', 'pendiente', 'pendiente', 'pendiente', 'pendiente', 'pendiente', 'pendiente']);
  });

  it('IDEXUD: firmado por el jefe alerta y queda como etapa actual de Suscrito', () => {
    const c = contratoPrueba({ estado: 'suscrito', unidadId: IDEXUD, estadoInternoId: id('FIRMADO_JEFE'), diasEnEstadoInterno: 4 });
    expect(alertaDe(c, hoy)?.texto).toBe('Lleva 4 días en Firmado por el jefe · Suscrito');
    expect(situaciones(c).map(([, s]) => s)).toEqual([
      'completada',
      'completada',
      'completada',
      'completada',
      'completada',
      'actual',
      'pendiente',
    ]);
  });
});
