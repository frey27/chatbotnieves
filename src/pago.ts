export function calcularVuelto(total: number, montoConQuePaga: number): { vuelto: number; alcanza: boolean } {
  const vuelto = Math.round((montoConQuePaga - total) * 100) / 100;
  return { vuelto, alcanza: montoConQuePaga >= total };
}
