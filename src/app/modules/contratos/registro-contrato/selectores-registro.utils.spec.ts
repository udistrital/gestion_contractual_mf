import { ParametroResponse } from 'src/app/types/types';
import { environment } from 'src/environments/environment';
import {
  filtrarMonedas,
  filtrarOrigenesRecursos,
  filtrarOrigenPresupuestoPorUnidad,
  filtrarRegimenesContratacion,
  filtrarTiposContrato,
  filtrarTiposGasto,
  resolverProcedimientoOtrosId,
  resolverTemaGastoDefectoId,
} from './selectores-registro.utils';

const param = (Id: number, Nombre: string, CodigoAbreviacion = ''): ParametroResponse => ({
  Id,
  Nombre,
  CodigoAbreviacion,
});

describe('selectores-registro.utils (#436)', () => {
  describe('filtrarTiposContrato', () => {
    const catalogo: ParametroResponse[] = [
      param(6546, 'Contrato de Prestación de Servicios Profesionales o Apoyo a la Gestión'),
      param(6542, 'Contrato de Comisión de Estudios'),
      param(9001, 'Contrato de Comisión de Estudio Especial'),
      param(6543, 'Contrato de Obra'),
    ];

    it('excluye Contrato de Comisión de Estudios por ID y por nombre sin tilde', () => {
      const filtrados = filtrarTiposContrato(catalogo);
      expect(filtrados.map((p) => p.Id)).toEqual([6546, 6543]);
    });

    it('conserva la opción histórica en modo visualización', () => {
      const filtrados = filtrarTiposContrato(catalogo, 6542, true);
      expect(filtrados.map((p) => p.Id)).toEqual([6546, 6543, 6542]);
    });
  });

  describe('filtrarRegimenesContratacion', () => {
    const catalogo: ParametroResponse[] = [
      param(1, '1 - Ley 80 de 1993'),
      param(5, '5 - Estatuto de Contratación Universidad Distrital (Acuerdo 03)'),
      param(6, '6 - Régimen Especial Privado'),
    ];

    it('conserva exclusivamente la opción 5 - Estatuto de Contratación Universidad Distrital (Acuerdo 03)', () => {
      const filtrados = filtrarRegimenesContratacion(catalogo);
      expect(filtrados.map((p) => p.Id)).toEqual([5]);
    });

    it('retorna arreglo vacío si el catálogo llega vacío', () => {
      expect(filtrarRegimenesContratacion([])).toEqual([]);
    });

    it('conserva un régimen histórico en modo visualización', () => {
      const filtrados = filtrarRegimenesContratacion(catalogo, 1, true);
      expect(filtrados.map((p) => p.Id)).toEqual([5, 1]);
    });
  });

  describe('resolverProcedimientoOtrosId', () => {
    it('prioriza el ítem con prefijo 6 y nombre Otros', () => {
      const catalogo = [
        param(10, '2 - Menor cuantía'),
        param(60, '6 - Otro trámite'),
        param(66, '6 - Otros'),
      ];
      expect(resolverProcedimientoOtrosId(catalogo)).toBe(66);
    });

    it('retorna null cuando el catálogo está vacío o no tiene coincidencia', () => {
      expect(resolverProcedimientoOtrosId([])).toBeNull();
      expect(resolverProcedimientoOtrosId([param(1, '1 - Licitación pública')])).toBeNull();
    });
  });

  describe('filtrarMonedas', () => {
    const catalogo: ParametroResponse[] = [
      param(environment.PESO_COLOMBIANO_ID, 'Pesos Colombianos', 'COP'),
      param(6635, 'Dólar Americano', 'USD'),
      param(6636, 'Euro', 'EUR'),
      param(6637, 'Libra Esterlina', 'GBP'),
      param(6638, 'Yen Japonés', 'JPY'),
    ];

    it('conserva únicamente COP, USD y EUR', () => {
      const filtrados = filtrarMonedas(catalogo);
      expect(filtrados.map((p) => p.Id)).toEqual([
        environment.PESO_COLOMBIANO_ID,
        6635,
        6636,
      ]);
    });

    it('conserva una moneda histórica en modo visualización', () => {
      const filtrados = filtrarMonedas(catalogo, 6637, true);
      expect(filtrados.map((p) => p.Id)).toContain(6637);
    });
  });

  describe('filtrarOrigenesRecursos', () => {
    const catalogo: ParametroResponse[] = [
      param(10, 'Origen de Recursos', '0'),
      param(11, 'Genérico'),
      param(12, '1 - Nación', '1'),
      param(13, 'Sin clasificar'),
      param(14, '7 - Recursos Propios', '7'),
    ];

    it('suprime los ítems genéricos o sin clasificar', () => {
      const filtrados = filtrarOrigenesRecursos(catalogo);
      expect(filtrados.map((p) => p.Id)).toEqual([12, 14]);
    });

    it('conserva el ítem guardado en modo visualización', () => {
      const filtrados = filtrarOrigenesRecursos(catalogo, 11, true);
      expect(filtrados.map((p) => p.Id)).toEqual([12, 14, 11]);
    });
  });

  describe('filtrarOrigenPresupuestoPorUnidad', () => {
    const catalogo: ParametroResponse[] = [
      param(101, '1 - Nación'),
      param(104, '4 - Propio'),
      param(105, '5 - Unidad de Extensión'),
      param(106, '6 - Otros'),
    ];

    it('deja únicamente 4 - Propio para Rectoría (6818)', () => {
      const filtrados = filtrarOrigenPresupuestoPorUnidad(
        catalogo,
        environment.UNIDADES_EJECUTORAS.RECTORIA
      );
      expect(filtrados.map((p) => p.Id)).toEqual([104]);
    });

    it('deja únicamente 5 - Unidad de Extensión para IDEXUD (6819)', () => {
      const filtrados = filtrarOrigenPresupuestoPorUnidad(
        catalogo,
        environment.UNIDADES_EJECUTORAS.IDEXUD
      );
      expect(filtrados.map((p) => p.Id)).toEqual([105]);
    });

    it('ofrece ambas opciones cuando aún no se ha elegido unidad ejecutora', () => {
      const filtrados = filtrarOrigenPresupuestoPorUnidad(catalogo, null);
      expect(filtrados.map((p) => p.Id)).toEqual([104, 105]);
    });

    it('conserva el valor histórico en modo visualización', () => {
      const filtrados = filtrarOrigenPresupuestoPorUnidad(
        catalogo,
        environment.UNIDADES_EJECUTORAS.RECTORIA,
        101,
        true
      );
      expect(filtrados.map((p) => p.Id)).toEqual([104, 101]);
    });
  });

  describe('filtrarTiposGasto', () => {
    const catalogo: ParametroResponse[] = [
      param(1, '1 - Inversión'),
      param(2, '2 - Funcionamiento'),
      param(3, '3 - Operación Comercial'),
      param(4, '4 - Servicio de la Deuda'),
      param(5, '5 - Contratación derivada'),
    ];

    it('habilita únicamente las opciones 1, 2 y 5', () => {
      const filtrados = filtrarTiposGasto(catalogo);
      expect(filtrados.map((p) => p.Id)).toEqual([1, 2, 5]);
    });

    it('conserva opción histórica en modo visualización', () => {
      const filtrados = filtrarTiposGasto(catalogo, 3, true);
      expect(filtrados.map((p) => p.Id)).toEqual([1, 2, 5, 3]);
    });
  });

  describe('resolverTemaGastoDefectoId', () => {
    it('resuelve 6 - Prestación de Servicios por defecto', () => {
      const catalogo = [
        param(1, '1 - Dotación'),
        param(60, '6 - Prestación de Servicios'),
      ];
      expect(resolverTemaGastoDefectoId(catalogo)).toBe(60);
    });

    it('retorna null si no existe coincidencia', () => {
      expect(resolverTemaGastoDefectoId([param(1, '1 - Dotación')])).toBeNull();
    });
  });
});
