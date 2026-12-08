import {
  formatearPlazo,
  GRUPO_PLAZO_POR_TIPO_CONTRATO,
  TEXTO_PLAZO,
  TEXTO_PLAZO_SIN_PLANTILLA,
  textoPlazoPorTipo,
} from './plazo-clausula';

describe('Texto de la cláusula de plazo por tipo de contrato', () => {
  it.each([
    [6539, 'a'],
    [6544, 'a'],
    [6537, 'b'],
    [6538, 'b'],
    [6543, 'c'],
    [6545, 'c'],
    [6546, 'c'],
  ])('el tipo %d usa el texto del grupo %s', (tipo, grupo) => {
    expect(GRUPO_PLAZO_POR_TIPO_CONTRATO[tipo]).toBe(grupo);
    expect(textoPlazoPorTipo(tipo)).toBe(TEXTO_PLAZO[grupo as 'a' | 'b' | 'c']);
  });

  it.each([6540, 6541, 6542, 6547, 6548, 1, null, undefined])(
    'el tipo %p, sin plantilla, usa el texto genérico',
    (tipo) => {
      expect(textoPlazoPorTipo(tipo as any)).toBe(TEXTO_PLAZO_SIN_PLANTILLA);
    }
  );

  it('ningún texto trae "días calendario" fijo', () => {
    for (const texto of [...Object.values(TEXTO_PLAZO), TEXTO_PLAZO_SIN_PLANTILLA]) {
      expect(texto).not.toMatch(/d[ií]as calendario/i);
      expect(texto).toContain('{{plazo_ejecucion}}');
    }
  });

  it('solo el grupo a lleva "calendario"', () => {
    expect(TEXTO_PLAZO.a).toContain('{{plazo_ejecucion}} calendario');
    expect(TEXTO_PLAZO.b).not.toMatch(/calendario/);
    expect(TEXTO_PLAZO.c).not.toMatch(/calendario/);
  });

  it.each([
    [6, 'MESES', '6 MESES'],
    [15, 'DIAS', '15 DIAS'],
    [6, null, '6'],
    [null, 'MESES', ''],
    ['', 'MESES', ''],
  ])('formatearPlazo(%p, %p) = %p', (plazo, unidad, esperado) => {
    expect(formatearPlazo(plazo, unidad)).toBe(esperado);
  });
});
