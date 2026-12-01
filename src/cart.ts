import { z } from 'zod';
import { buscarProducto, carta, type Producto } from './carta.js';

export const cartItemSchema = z.object({
  productoId: z.string(),
  cantidad: z.number().int().min(1).max(10),
  presa: z.enum(['pierna', 'pecho']).optional(),
  cremas: z.record(z.string(), z.number().int().min(0).max(10)).optional(),
  opcion: z.string().optional(),
});

// shortcut: tope simple contra un cart_json gigante armado a mano; si el carrito
// real de un pedido llega a necesitar mas de 50 lineas, subir este numero.
const MAX_ITEMS_CARRITO = 50;

// Tope por defecto para salchipapa/salchihigado, cuyo numero real de cremas
// incluidas todavia no confirma el dueno (ver _todo en carta.json) — evita que
// el total de cremas quede sin limite mientras tanto.
const MAX_CREMAS_SIN_CONFIRMAR = 10;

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
    const result = z.array(cartItemSchema).max(MAX_ITEMS_CARRITO).safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export function serializeCart(items: CartItem[]): string {
  return JSON.stringify(items);
}

// Valida una linea completa contra las reglas del producto (presa obligatoria,
// opcion valida, cremas solo si el producto las admite y dentro de su limite).
// Se usa tanto al agregar un item nuevo como, otra vez, cada vez que se
// recalcula el carrito completo — el cart_json viaja por el cliente entre
// pantallas, asi que no basta con validar una sola vez al agregarlo.
export function validarNuevoItem(item: CartItem, producto?: Producto): string | null {
  const prod = producto ?? buscarProducto(item.productoId);
  if (!prod) return 'Producto no encontrado.';

  if (prod.requiere_presa && !item.presa) {
    return 'Elige la presa (pierna o pecho).';
  }

  if (item.opcion && (!prod.opciones || !prod.opciones.includes(item.opcion))) {
    return `Opcion invalida: ${item.opcion}.`;
  }

  if (item.cremas) {
    if (!prod.lleva_cremas) return 'Este producto no admite cremas.';
    const cremasValidas = new Set(carta.cremas);
    for (const nombre of Object.keys(item.cremas)) {
      if (!cremasValidas.has(nombre)) return `Crema invalida: ${nombre}.`;
    }
    const total = Object.values(item.cremas).reduce((a, b) => a + b, 0);
    const limite = typeof prod.cremas_incluidas === 'number' ? prod.cremas_incluidas : MAX_CREMAS_SIN_CONFIRMAR;
    if (total > limite) {
      return `Puedes elegir hasta ${limite} cremas en total.`;
    }
  }

  return null;
}

// Recalcula precios SIEMPRE desde la carta (nunca se confia en el precio que
// pudiera venir del cliente) y vuelve a validar cada linea contra las reglas
// del producto. Los items con un producto desconocido o que ya no pasan la
// validacion (carrito manipulado a mano, reglas que cambiaron, etc.) se
// descartan en vez de romper la pantalla.
export function calcularCarrito(items: CartItem[]): { lines: CartLine[]; total: number } {
  const lines: CartLine[] = [];
  let total = 0;

  for (const item of items) {
    const producto = buscarProducto(item.productoId);
    if (!producto) continue;
    if (validarNuevoItem(item, producto) !== null) continue;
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
