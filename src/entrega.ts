import { z } from 'zod';
import { carritoIncluyePromoSoloDelivery, type CartItem } from './cart.js';

export const entregaSchema = z.object({
  nombre: z.string().min(1),
  tipo_entrega: z.enum(['delivery', 'recojo']),
  direccion: z.string(),
  referencia: z.string(),
});

export type Entrega = z.infer<typeof entregaSchema>;

// entrega_json viaja por el cliente entre ENTREGA, PAGO y RESUMEN: se vuelve a
// validar aqui (no solo al crearlo en ENTREGA) para que un valor manipulado a
// mano no se cuele saltandose, por ejemplo, la regla de "promo solo delivery".
export function parseEntrega(entregaJson: string | undefined, cartItems: CartItem[]): Entrega | null {
  if (!entregaJson) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(entregaJson);
  } catch {
    return null;
  }

  const result = entregaSchema.safeParse(parsed);
  if (!result.success) return null;

  const entrega = result.data;
  if (entrega.tipo_entrega === 'delivery' && !entrega.direccion.trim()) return null;
  if (entrega.tipo_entrega === 'recojo' && carritoIncluyePromoSoloDelivery(cartItems)) return null;

  return entrega;
}
