import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cache = new Map<string, string>();

// Fotos de producto, opcionales: si no existe el archivo para un producto, el
// Flow simplemente no muestra imagen (mostrar_foto queda en false).
export function buscarFotoBase64(productoId: string): string | undefined {
  if (cache.has(productoId)) return cache.get(productoId);

  const ruta = join(__dirname, 'fotos', `${productoId}.b64.txt`);
  if (!existsSync(ruta)) return undefined;

  const b64 = readFileSync(ruta, 'utf8').trim();
  cache.set(productoId, b64);
  return b64;
}
