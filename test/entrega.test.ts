import { describe, expect, it } from 'vitest';
import { parseEntrega } from '../src/entrega.js';

describe('parseEntrega', () => {
  it('acepta una entrega valida por delivery', () => {
    const json = JSON.stringify({ nombre: 'Maria', tipo_entrega: 'delivery', direccion: 'Av. Siempre Viva 123', referencia: '' });
    expect(parseEntrega(json, [])).not.toBeNull();
  });

  it('rechaza delivery sin direccion', () => {
    const json = JSON.stringify({ nombre: 'Maria', tipo_entrega: 'delivery', direccion: '', referencia: '' });
    expect(parseEntrega(json, [])).toBeNull();
  });

  it('rechaza recojo si el carrito tiene la promo solo-delivery, aunque el entrega_json diga lo contrario', () => {
    const json = JSON.stringify({ nombre: 'Maria', tipo_entrega: 'recojo', direccion: '', referencia: '' });
    const cart = [{ productoId: 'promo_entero_gaseosa', cantidad: 1 }];
    expect(parseEntrega(json, cart)).toBeNull();
  });

  it('rechaza JSON invalido o incompleto', () => {
    expect(parseEntrega('{no es json', [])).toBeNull();
    expect(parseEntrega('{}', [])).toBeNull();
    expect(parseEntrega(undefined, [])).toBeNull();
  });
});
