export const ROLES_SUPERVISOR_DEPENDENCIA: ReadonlyArray<string> = [
  'JEFE_DEPENDENCIA',
  'ASISTENTE_DEPENDENCIA',
];

const ROLES_SIN_LIMITE: ReadonlyArray<string> = [
  'JEFE_CONTRATACION_RECTOR',
  'JEFE_CONTRATACION_IDEXUD',
  'ORDENADOR_DEL_GASTO',
  'ABOGADO_CONTRATACION_RECTOR',
  'ABOGADO_CONTRATACION_IDEXUD',
  'SUPERVISOR',
];

/** Misma regla que aplica el MID en los listados. */
export function consultaPorDependencia(roles: ReadonlyArray<string> | null | undefined): boolean {
  const propios = roles ?? [];
  return (
    propios.some((rol) => ROLES_SUPERVISOR_DEPENDENCIA.includes(rol)) &&
    !propios.some((rol) => ROLES_SIN_LIMITE.includes(rol))
  );
}
