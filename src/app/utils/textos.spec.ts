import { conPuntoFinal } from './textos';

describe('conPuntoFinal', () => {
  it('agrega el punto si falta y no lo duplica', () => {
    expect(conPuntoFinal('La póliza cambió')).toBe('La póliza cambió.');
    expect(conPuntoFinal('La póliza cambió.')).toBe('La póliza cambió.');
    expect(conPuntoFinal('  ¿Intentar de nuevo?  ')).toBe('¿Intentar de nuevo?');
  });

  it('vacío o nulo da texto vacío', () => {
    expect(conPuntoFinal('')).toBe('');
    expect(conPuntoFinal(null)).toBe('');
  });
});
