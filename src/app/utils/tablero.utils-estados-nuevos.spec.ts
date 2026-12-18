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
    const nuevos = ['ENVIADO_SIN_APROBACION', 'EN_REVISION_CONTRAPARTES', 'MINUTA_APROBADA', 'AJUSTE_CONTRATISTA',
      'EN_REVISION_PROYECTO', 'APROBADO_PROYECTO', 'EN_REVISION_ABOGADO', 'AJUSTE_DOCUMENTOS', 'EN_REVISION_FINANCIERA'] as const;
    // Sin id en Parámetros: en 0 o, los de la #437, aún sin clave en este environment
    nuevos.forEach((clave) => expect((EI as Record<string, number>)[clave] || 0).toBe(0));
    const ids = nuevos.map(id);
    expect(new Set(ids).size).toBe(nuevos.length);
    ids.forEach((i) => expect(i).toBeLessThan(0));
    expect(NOMBRES_ESTADOS_INTERNOS[id('AJUSTE_DOCUMENTOS')]).toBe('Ajuste de documentos');
    expect(id('BORRADOR')).toBe(EI.BORRADOR);
  });

  it('IDEXUD arma sus etapas completas aunque los estados nuevos sigan en 0', () => {
    expect(etapasDelEstado(IDEXUD, 'porSuscribir').map((i) => NOMBRES_ESTADOS_INTERNOS[i])).toEqual([
      'Borrador',
      'En revisión del proyecto',
      'Aprobado por el proyecto',
      'En firma del contratista',
      'Firmado por el contratista',
    ]);
    expect(etapasDelEstado(IDEXUD, 'suscrito').map((i) => NOMBRES_ESTADOS_INTERNOS[i])).toEqual([
      'En revisión del abogado(a)',
      'En revisión financiera',
      'En revisión del jefe',
      'Aprobado por el jefe',
      'Firmas completas',
    ]);
  });

  it('Rectoría: el ajuste del contratista alerta con su nombre y ocupa En firma del contratista', () => {
    const c = contratoPrueba({ estado: 'suscrito', unidadId: RECTORIA, estadoInternoId: id('AJUSTE_CONTRATISTA'), diasEnEstadoInterno: 4 });
    expect(alertaDe(c, hoy)?.texto).toBe('Lleva 4 días en En ajuste del contratista · Suscrito');
    expect(situaciones(c)).toEqual([
      ['En revisión de las partes', 'completada'],
      ['En firma del ordenador', 'completada'],
      ['Firmado por el ordenador', 'completada'],
      ['En ajuste del contratista', 'actual'],
      ['Firmado por el contratista', 'pendiente'],
      ['Minuta aprobada', 'pendiente'],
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

  it('IDEXUD: el ajuste de documentos vuelve a Por suscribir y ocupa Firmado por el contratista', () => {
    const c = contratoPrueba({ estado: 'porSuscribir', unidadId: IDEXUD, estadoInternoId: id('AJUSTE_DOCUMENTOS'), diasEnEstadoInterno: 6 });
    expect(alertaDe(c, hoy)).toMatchObject({ prioridad: 'alta', texto: 'Lleva 6 días en Ajuste de documentos · Por suscribir' });
    expect(situaciones(c)).toEqual([
      ['Borrador', 'completada'],
      ['En revisión del proyecto', 'completada'],
      ['Aprobado por el proyecto', 'completada'],
      ['En firma del contratista', 'completada'],
      ['Ajuste de documentos', 'actual'],
    ]);
  });

  it('IDEXUD: en revisión financiera alerta y queda como etapa actual de Suscrito', () => {
    const c = contratoPrueba({ estado: 'suscrito', unidadId: IDEXUD, estadoInternoId: id('EN_REVISION_FINANCIERA'), diasEnEstadoInterno: 4 });
    expect(alertaDe(c, hoy)?.texto).toBe('Lleva 4 días en En revisión financiera · Suscrito');
    expect(situaciones(c).map(([, s]) => s)).toEqual(['completada', 'actual', 'pendiente', 'pendiente', 'pendiente']);
  });
});
