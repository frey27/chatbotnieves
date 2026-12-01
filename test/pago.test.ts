import { describe, expect, it } from 'vitest';
import { calcularVuelto } from '../src/pago.js';

describe('calcularVuelto', () => {
  it('calcula el vuelto cuando el monto alcanza', () => {
    expect(calcularVuelto(106, 200)).toEqual({ vuelto: 94, alcanza: true });
  });

  it('marca que no alcanza cuando el monto es menor al total', () => {
    expect(calcularVuelto(106, 100)).toEqual({ vuelto: -6, alcanza: false });
  });

  it('paga exacto -> vuelto 0', () => {
    expect(calcularVuelto(106, 106)).toEqual({ vuelto: 0, alcanza: true });
  });
});
