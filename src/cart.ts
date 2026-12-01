import { z } from 'zod';
import { buscarProducto, carta, type Producto } from './carta.js';

export const cartItemSchema = z.object({
  productoId: z.string(),
  cantidad: z.number().int().min(1).max(10),
  presa: z.enum(['pierna', 'pecho']).optional(),
  cremas: z.record(z.string(), z.number().int().min(0)).optional(),
  opcion: z.string().optional(),
});

export type CartItem = z.infer<typeof cartItemSchema>;

export interface CartLine {
  item: CartItem;
  producto: Producto;
  subtotal: number;
}

// El carrito nunca se guarda en el servidor: viaja como string JSON en cada
// pantalla. Si llega corrupto o vacio, se trata como carrito vacio.
export function parseCart(cartJson: string | undefined | null): CartItem[] {
  if (!cartJson) return [];
  try {
    const parsed: unknown = JSON.parse(cartJson);
    const result = z.array(cartItemSchema).safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export function serializeCart(items: CartItem[]): string {
  return JSON.stringify(items);
}

// Valida una linea nueva antes de agregarla al carrito (presa obligatoria,
// cremas dentro del limite del producto). Devuelve el mensaje de error, o
// null si es valida.
export function validarNuevoItem(item: CartItem): string | null {
  const producto = buscarProducto(item.productoId);
  if (!producto) return 'Producto no encontrado.';

  if (producto.requiere_presa && !item.presa) {
    return 'Elige la presa (pierna o pecho).';
  }

  if (item.cremas) {
    const cremasValidas = new Set(carta.cremas);
    for (const nombre of Object.keys(item.cremas)) {
      if (!cremasValidas.has(nombre)) return `Crema invalida: ${nombre}.`;
    }
    const total = Object.values(item.cremas).reduce((a, b) => a + b, 0);
    if (typeof producto.cremas_incluidas === 'number' && total > producto.cremas_incluidas) {
      return `Puedes elegir hasta ${producto.cremas_incluidas} cremas en total.`;
    }
  }

  return null;
}

// Recalcula precios SIEMPRE desde la carta (nunca se confia en el precio que
// pudiera venir del cliente). Los items con un producto desconocido se
// descartan en vez de romper la pantalla.
export function calcularCarrito(items: CartItem[]): { lines: CartLine[]; total: number } {
  const lines: CartLine[] = [];
  let total = 0;

  for (const item of items) {
    const producto = buscarProducto(item.productoId);
    if (!producto) continue;
    const subtotal = producto.precio * item.cantidad;
    lines.push({ item, producto, subtotal });
    total += subtotal;
  }

  return { lines, total: Math.round(total * 100) / 100 };
}

export function carritoIncluyePromoSoloDelivery(items: CartItem[]): boolean {
  return items.some((item) => {
    const producto = buscarProducto(item.productoId);
    return producto?.solo_delivery === true;
  });
}

export function describirLinea(line: CartLine): string {
  const partes: string[] = [];
  if (line.item.presa) partes.push(line.item.presa === 'pierna' ? 'Pierna' : 'Pecho');
  if (line.item.opcion) partes.push(line.item.opcion);
  if (line.item.cremas) {
    const cremasElegidas = Object.entries(line.item.cremas)
      .filter(([, cantidad]) => cantidad > 0)
      .map(([nombre, cantidad]) => `${nombre} x${cantidad}`);
    if (cremasElegidas.length > 0) partes.push(cremasElegidas.join(', '));
  }
  return partes.join(' · ');
}
