import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Producto {
  id: string;
  nombre: string;
  precio: number;
  descripcion: string;
  lleva_cremas?: boolean;
  cremas_incluidas?: number | null;
  requiere_presa?: boolean;
  opciones?: string[];
  solo_delivery?: boolean;
}

interface Categoria {
  id: string;
  nombre: string;
  productos: Producto[];
}

interface Carta {
  cremas: string[];
  promos: Producto[];
  categorias: Categoria[];
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(join(__dirname, 'carta.json'), 'utf8');

export const carta: Carta = JSON.parse(raw);

export function buscarProducto(id: string): Producto | undefined {
  const enPromos = carta.promos.find((p) => p.id === id);
  if (enPromos) return enPromos;
  for (const categoria of carta.categorias) {
    const encontrado = categoria.productos.find((p) => p.id === id);
    if (encontrado) return encontrado;
  }
  return undefined;
}

export function buscarCategoria(id: string): Categoria | undefined {
  return carta.categorias.find((c) => c.id === id);
}
