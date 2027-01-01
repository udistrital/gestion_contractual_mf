import { consultaPorDependencia } from './supervisor-dependencia';

describe('consultaPorDependencia', () => {
  it.each([
    [['JEFE_DEPENDENCIA'], true],
    [['ASISTENTE_DEPENDENCIA'], true],
    [['JEFE_DEPENDENCIA', 'PROVEEDOR'], true],
    [['JEFE_DEPENDENCIA', 'JEFE_CONTRATACION_RECTOR'], false],
    [['ASISTENTE_DEPENDENCIA', 'ABOGADO_CONTRATACION_IDEXUD'], false],
    [['JEFE_DEPENDENCIA', 'ORDENADOR_DEL_GASTO'], false],
    [['JEFE_DEPENDENCIA', 'SUPERVISOR'], false],
    [['SUPERVISOR'], false],
    [['PROVEEDOR'], false],
    [[], false],
    [null, false],
  ])('roles %p: %p', (roles, esperado) => {
    expect(consultaPorDependencia(roles)).toBe(esperado);
  });
});
