import { describe, expect, it } from 'vitest';
import {
  calcularCarrito,
  carritoIncluyePromoSoloDelivery,
  describirLinea,
  parseCart,
  serializeCart,
  validarNuevoItem,
  type CartItem,
} from '../src/cart.js';

describe('parseCart', () => {
  it('devuelve carrito vacio si el string es invalido', () => {
    expect(parseCart(undefined)).toEqual([]);
    expect(parseCart('')).toEqual([]);
    expect(parseCart('{no es json')).toEqual([]);
    expect(parseCart('{"no":"es un arreglo"}')).toEqual([]);
  });

  it('ida y vuelta con serializeCart', () => {
    const items: CartItem[] = [{ productoId: 'octavo_pollo', cantidad: 2 }];
    expect(parseCart(serializeCart(items))).toEqual(items);
  });

  it('descarta un item con una cantidad de crema absurda (fuera del esquema)', () => {
    const cartJson = JSON.stringify([{ productoId: 'octavo_pollo', cantidad: 1, cremas: { mayonesa: 999 } }]);
    expect(parseCart(cartJson)).toEqual([]);
  });
});

describe('validarNuevoItem', () => {
  it('exige presa en 1/4 de pollo', () => {
    const error = validarNuevoItem({ productoId: 'cuarto_pollo', cantidad: 1 });
    expect(error).toMatch(/presa/i);
  });

  it('acepta 1/4 de pollo con presa', () => {
    const error = validarNuevoItem({ productoId: 'cuarto_pollo', cantidad: 1, presa: 'pierna' });
    expect(error).toBeNull();
  });

  it('rechaza mas cremas que el limite del producto', () => {
    const error = validarNuevoItem({
      productoId: 'octavo_pollo', // cremas_incluidas: 5
      cantidad: 1,
      cremas: { mayonesa: 3, ketchup: 3 },
    });
    expect(error).toMatch(/5 cremas/);
  });

  it('acepta cremas dentro del limite (3 aji + 2 mayonesa = 5)', () => {
    const error = validarNuevoItem({
      productoId: 'octavo_pollo',
      cantidad: 1,
      cremas: { aji: 3, mayonesa: 2 },
    });
    expect(error).toBeNull();
  });

  it('rechaza un producto desconocido', () => {
    expect(validarNuevoItem({ productoId: 'no-existe', cantidad: 1 })).toMatch(/no encontrado/i);
  });

  it('rechaza cremas en un producto que no las admite', () => {
    const error = validarNuevoItem({ productoId: 'salchinuggets', cantidad: 1, cremas: { mayonesa: 1 } });
    expect(error).toMatch(/no admite cremas/);
  });

  it('aplica un tope por defecto cuando cremas_incluidas aun no esta confirmado (salchipapa)', () => {
    const error = validarNuevoItem({ productoId: 'salchipapa', cantidad: 1, cremas: { mayonesa: 20 } });
    expect(error).toMatch(/puedes elegir hasta/i);
  });

  it('rechaza una opcion que no pertenece al producto', () => {
    const error = validarNuevoItem({ productoId: 'gaseosa_1l', cantidad: 1, opcion: 'Pepsi' });
    expect(error).toMatch(/opcion invalida/i);
  });
});

describe('calcularCarrito revalida la estructura (no solo el precio)', () => {
  it('descarta una linea con cremas manipuladas a mano que exceden el limite', () => {
    const cartJson = JSON.stringify([{ productoId: 'octavo_pollo', cantidad: 1, cremas: { mayonesa: 10 } }]);
    const { lines, total } = calcularCarrito(parseCart(cartJson));
    expect(lines).toHaveLength(0);
    expect(total).toBe(0);
  });

  it('descarta un 1/4 de pollo sin presa aunque venga armado a mano en el cart_json', () => {
    const cartJson = JSON.stringify([{ productoId: 'cuarto_pollo', cantidad: 1 }]);
    const { lines } = calcularCarrito(parseCart(cartJson));
    expect(lines).toHaveLength(0);
  });
});

describe('calcularCarrito', () => {
  it('suma el total recalculando el precio desde la carta (ignora el del cliente)', () => {
    const { lines, total } = calcularCarrito([
      { productoId: 'octavo_pollo', cantidad: 2 }, // 13 * 2 = 26
      { productoId: 'gaseosa_1l', cantidad: 1, opcion: 'Inca Kola' }, // 10
    ]);
    expect(total).toBe(36);
    expect(lines).toHaveLength(2);
  });

  it('descarta items con producto desconocido sin romper', () => {
    const { lines, total } = calcularCarrito([{ productoId: 'fantasma', cantidad: 1 }]);
    expect(lines).toHaveLength(0);
    expect(total).toBe(0);
  });
});

describe('carritoIncluyePromoSoloDelivery', () => {
  it('detecta la promo que solo aplica a delivery', () => {
    expect(carritoIncluyePromoSoloDelivery([{ productoId: 'promo_entero_gaseosa', cantidad: 1 }])).toBe(true);
    expect(carritoIncluyePromoSoloDelivery([{ productoId: 'octavo_pollo', cantidad: 1 }])).toBe(false);
  });
});

describe('describirLinea', () => {
  it('arma la descripcion con presa y cremas elegidas', () => {
    const { lines } = calcularCarrito([
      { productoId: 'cuarto_pollo', cantidad: 1, presa: 'pierna', cremas: { mayonesa: 2, ketchup: 1, aji: 0 } },
    ]);
    expect(describirLinea(lines[0]!)).toBe('Pierna · mayonesa x2, ketchup x1');
  });
});
