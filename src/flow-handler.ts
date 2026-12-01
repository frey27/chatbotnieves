import { buscarCategoria, buscarProducto, carta } from './carta.js';
import {
  calcularCarrito,
  carritoIncluyePromoSoloDelivery,
  describirLinea,
  parseCart,
  serializeCart,
  validarNuevoItem,
  type CartItem,
} from './cart.js';
import { parseEntrega } from './entrega.js';
import { buscarFotoBase64 } from './fotos.js';
import { calcularVuelto } from './pago.js';

export interface FlowRequestBody {
  version: string;
  action: 'ping' | 'INIT' | 'BACK' | 'data_exchange';
  screen?: string;
  data?: Record<string, unknown>;
  flow_token?: string;
}

interface ScreenResponse {
  screen: string;
  data: Record<string, unknown>;
}

// Emojis para que las listas no se vean como puro texto corrido (WhatsApp no
// permite colores/iconos propios en NavigationList, esto es lo que si se puede).
const EMOJI_CATEGORIA: Record<string, string> = {
  pollos: '🍗',
  salchis: '🌭',
  bebidas: '🥤',
  acompanamientos: '🍟',
};
const EMOJI_PROMO = '🎉';
const EMOJI_CARRITO = '🛒';

function getString(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key];
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return undefined;
}

// Limites duros de Meta para NavigationList (title 30, description 20,
// metadata 80) que la validacion al subir el flow.json NO revisa porque el
// contenido es dinamico (lo arma el servidor en cada respuesta) — hay que
// recortarlo nosotros mismos o WhatsApp rechaza la pantalla en vivo.
function truncar(texto: string, max: number): string {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

function getNumber(data: Record<string, unknown>, key: string): number | undefined {
  const value = data[key];
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isNaN(n) ? undefined : n;
  }
  return undefined;
}

// ---------- MENU ----------

function construirMenu(cartJson: string): ScreenResponse {
  const cart = parseCart(cartJson);
  const items: Record<string, unknown>[] = [];

  for (const promo of carta.promos) {
    // La promo (pollo entero + gaseosa) reusa la foto del pollo entero.
    const foto = buscarFotoBase64(promo.id) ?? buscarFotoBase64('pollo_entero');
    items.push({
      id: promo.id,
      ...(foto ? { start: { image: foto } } : {}),
      'main-content': { title: truncar(`${EMOJI_PROMO} ${promo.nombre}`, 30), metadata: `S/${promo.precio}` },
      'on-click-action': { name: 'data_exchange', payload: { selected: `promo:${promo.id}`, cart_json: cartJson } },
    });
  }

  for (const categoria of carta.categorias) {
    const desde = Math.min(...categoria.productos.map((p) => p.precio));
    const emoji = EMOJI_CATEGORIA[categoria.id] ?? '🍽️';
    items.push({
      id: categoria.id,
      'main-content': { title: truncar(`${emoji} ${categoria.nombre}`, 30), metadata: `Desde S/${desde}` },
      'on-click-action': { name: 'data_exchange', payload: { selected: `categoria:${categoria.id}`, cart_json: cartJson } },
    });
  }

  if (cart.length > 0) {
    items.push({
      id: 'ver_carrito',
      'main-content': { title: `${EMOJI_CARRITO} Ver carrito (${cart.length})` },
      'on-click-action': { name: 'data_exchange', payload: { selected: 'ver_carrito', cart_json: cartJson } },
    });
  }

  return { screen: 'MENU', data: { cart_json: cartJson, list_items: items } };
}

function manejarMenu(data: Record<string, unknown>): ScreenResponse {
  const cartJson = getString(data, 'cart_json') ?? '[]';
  const selected = getString(data, 'selected') ?? '';

  if (selected === 'ver_carrito') return construirCarrito(cartJson);
  if (selected.startsWith('promo:')) return construirProducto(selected.slice('promo:'.length), null, cartJson);
  if (selected.startsWith('categoria:')) return construirCategoria(selected.slice('categoria:'.length), cartJson);
  return construirMenu(cartJson);
}

// ---------- CATEGORIA ----------

function construirCategoria(categoriaId: string, cartJson: string): ScreenResponse {
  const categoria = buscarCategoria(categoriaId);
  if (!categoria) return construirMenu(cartJson);

  const emojiCategoria = EMOJI_CATEGORIA[categoriaId] ?? '🍽️';
  const items: Record<string, unknown>[] = categoria.productos.map((p) => {
    const foto = buscarFotoBase64(p.id);
    return {
      id: p.id,
      ...(foto ? { start: { image: foto } } : {}),
      'main-content': { title: truncar(`${emojiCategoria} ${p.nombre}`, 30), metadata: `S/${p.precio}` },
      'on-click-action': {
        name: 'data_exchange',
        payload: { selected: `producto:${p.id}`, categoria_id: categoriaId, cart_json: cartJson },
      },
    };
  });

  const cart = parseCart(cartJson);
  if (cart.length > 0) {
    items.push({
      id: 'ver_carrito',
      'main-content': { title: `${EMOJI_CARRITO} Ver carrito (${cart.length})` },
      'on-click-action': { name: 'data_exchange', payload: { selected: 'ver_carrito', categoria_id: categoriaId, cart_json: cartJson } },
    });
  }

  return {
    screen: 'CATEGORIA',
    data: { cart_json: cartJson, categoria_id: categoriaId, categoria_nombre: categoria.nombre, list_items: items },
  };
}

function manejarCategoria(data: Record<string, unknown>): ScreenResponse {
  const cartJson = getString(data, 'cart_json') ?? '[]';
  const selected = getString(data, 'selected') ?? '';
  const categoriaId = getString(data, 'categoria_id') ?? '';

  if (selected === 'ver_carrito') return construirCarrito(cartJson);
  if (selected.startsWith('producto:')) {
    return construirProducto(selected.slice('producto:'.length), categoriaId || null, cartJson);
  }
  return construirMenu(cartJson);
}

// ---------- PRODUCTO ----------

interface EdicionCarrito {
  indice: number;
  item: CartItem;
}

function construirProducto(
  productoId: string,
  categoriaId: string | null,
  cartJson: string,
  errorMensaje = '',
  edicion?: EdicionCarrito,
): ScreenResponse {
  const producto = buscarProducto(productoId);
  if (!producto) return construirMenu(cartJson);

  const fotoB64 = buscarFotoBase64(productoId);
  const itemActual = edicion?.item;

  return {
    screen: 'PRODUCTO',
    data: {
      cart_json: cartJson,
      producto_id: productoId,
      categoria_id: categoriaId ?? '',
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      precio_texto: `S/${producto.precio}`,
      mostrar_foto: fotoB64 !== undefined,
      foto_b64: fotoB64 ?? '',
      mostrar_presa: producto.requiere_presa === true,
      mostrar_cremas: producto.lleva_cremas === true,
      cremas_max_texto: 'Escribe que cremas quieres, ej. "solo mayonesa" o "sin aji".',
      mostrar_opciones: Array.isArray(producto.opciones) && producto.opciones.length > 0,
      opciones: (producto.opciones ?? []).map((o) => ({ id: o, title: o })),
      error_mensaje: errorMensaje,
      // Al editar una linea ya existente del carrito, se precargan sus valores
      // y el boton pasa a decir "Guardar cambios" en vez de "Agregar al pedido".
      boton_texto: edicion ? '💾 Guardar cambios' : '➕ Agregar al pedido',
      indice_edicion: edicion ? String(edicion.indice) : '',
      cantidad_actual: String(itemActual?.cantidad ?? 1),
      presa_actual: itemActual?.presa ?? '',
      opcion_actual: itemActual?.opcion ?? '',
      cremas_actual: itemActual?.cremasNota ?? '',
    },
  };
}

function manejarProducto(data: Record<string, unknown>): ScreenResponse {
  const cartJson = getString(data, 'cart_json') ?? '[]';
  const productoId = getString(data, 'producto_id') ?? '';
  const categoriaId = getString(data, 'categoria_id') || null;
  const cantidad = getNumber(data, 'cantidad') ?? 1;
  const indiceEdicionTexto = getString(data, 'indice_edicion');
  const indiceEdicion =
    indiceEdicionTexto !== undefined && indiceEdicionTexto !== '' ? Number(indiceEdicionTexto) : undefined;

  const producto = buscarProducto(productoId);
  if (!producto) return construirMenu(cartJson);

  if (getString(data, 'accion') === 'quitar_del_carrito' && indiceEdicion !== undefined) {
    const items = parseCart(cartJson);
    if (!Number.isNaN(indiceEdicion) && indiceEdicion >= 0 && indiceEdicion < items.length) {
      items.splice(indiceEdicion, 1);
    }
    return construirCarrito(serializeCart(items));
  }

  // Los campos de presa/opcion/cremas solo se leen si de verdad aplican a ESTE
  // producto. WhatsApp a veces reenvia valores "pegados" de la pantalla PRODUCTO
  // anterior (mismo screen id, otro producto) aunque el componente ya no se
  // haya mostrado; ignorarlos aqui evita errores falsos como "este producto no
  // admite cremas" en un producto que nunca mostro el selector de cremas.
  const presaRaw = producto.requiere_presa ? getString(data, 'presa') : undefined;
  const opcion = producto.opciones && producto.opciones.length > 0 ? getString(data, 'opcion') : undefined;
  const cremasNota = producto.lleva_cremas ? getString(data, 'cremas') : undefined;

  const nuevoItem: CartItem = {
    productoId,
    cantidad,
    ...(presaRaw === 'pierna' || presaRaw === 'pecho' ? { presa: presaRaw } : {}),
    ...(opcion ? { opcion } : {}),
    ...(cremasNota && cremasNota.trim() ? { cremasNota: cremasNota.trim() } : {}),
  };

  const error = validarNuevoItem(nuevoItem, producto);
  if (error) {
    const edicion =
      indiceEdicion !== undefined && !Number.isNaN(indiceEdicion) ? { indice: indiceEdicion, item: nuevoItem } : undefined;
    return construirProducto(productoId, categoriaId, cartJson, error, edicion);
  }

  const cart = parseCart(cartJson);

  if (indiceEdicion !== undefined && !Number.isNaN(indiceEdicion) && indiceEdicion >= 0 && indiceEdicion < cart.length) {
    cart[indiceEdicion] = nuevoItem;
    return construirCarrito(serializeCart(cart));
  }

  cart.push(nuevoItem);
  const nuevoCartJson = serializeCart(cart);

  // routing_model solo valida la estructura del grafo AL SUBIR el archivo (no
  // admite ciclos ni rutas declaradas hacia atras), pero no restringe a que
  // pantalla responde el servidor en tiempo real. El dueno pidio que, tras
  // agregar, siempre vuelva al menu principal con las categorias (no se quede
  // en la categoria actual).
  return construirMenu(nuevoCartJson);
}

// ---------- CARRITO ----------
// Es una lista (como MENU/CATEGORIA) para poder mostrar la foto de cada
// producto; tocar una linea la quita del carrito. "Seguir agregando" y
// "Continuar" van como items mas de la lista (NavigationList no admite Footer
// ni otros componentes en la misma pantalla).

function construirCarrito(cartJson: string): ScreenResponse {
  const { lines, total } = calcularCarrito(parseCart(cartJson));

  const items: Record<string, unknown>[] = lines.map((line, index) => {
    const foto = buscarFotoBase64(line.item.productoId);
    const detalle = describirLinea(line);
    return {
      id: String(index),
      ...(foto ? { start: { image: foto } } : {}),
      'main-content': {
        title: truncar(`${line.item.cantidad} x ${line.producto.nombre}`, 30),
        // el detalle completo igual aparece en el resumen final, aqui solo cabe recortado.
        description: detalle ? truncar(detalle, 20) : undefined,
        metadata: `S/${line.subtotal} · Editar`,
      },
      'on-click-action': {
        name: 'data_exchange',
        payload: { editar_indice: String(index), producto_id: line.item.productoId, cart_json: cartJson },
      },
    };
  });

  items.push({
    id: 'seguir_agregando',
    'main-content': { title: '➕ Seguir agregando' },
    'on-click-action': { name: 'data_exchange', payload: { selected: 'seguir_agregando', cart_json: cartJson } },
  });

  if (lines.length > 0) {
    items.push({
      id: 'continuar',
      'main-content': { title: `✅ Continuar`, metadata: `Total: S/${total}` },
      'on-click-action': { name: 'data_exchange', payload: { selected: 'continuar', cart_json: cartJson } },
    });
  }

  return { screen: 'CARRITO', data: { cart_json: cartJson, list_items: items } };
}

function manejarCarrito(data: Record<string, unknown>): ScreenResponse {
  const cartJson = getString(data, 'cart_json') ?? '[]';
  const selected = getString(data, 'selected');
  const editarIndiceTexto = getString(data, 'editar_indice');
  const productoId = getString(data, 'producto_id');

  if (editarIndiceTexto !== undefined && productoId) {
    const indice = Number(editarIndiceTexto);
    const items = parseCart(cartJson);
    const itemExistente = items[indice];
    if (!Number.isNaN(indice) && itemExistente) {
      return construirProducto(productoId, null, cartJson, '', { indice, item: itemExistente });
    }
    return construirCarrito(cartJson);
  }

  if (selected === 'seguir_agregando') return construirMenu(cartJson);
  if (selected === 'continuar') {
    const items = parseCart(cartJson);
    if (items.length === 0) return construirCarrito(cartJson);
    return construirEntrega(cartJson);
  }
  return construirCarrito(cartJson);
}

// ---------- ENTREGA ----------

function construirEntrega(cartJson: string, errorMensaje = ''): ScreenResponse {
  const { total } = calcularCarrito(parseCart(cartJson));
  return {
    screen: 'ENTREGA',
    data: { cart_json: cartJson, total_texto: `Total productos: S/${total}`, error_mensaje: errorMensaje },
  };
}

function manejarEntrega(data: Record<string, unknown>): ScreenResponse {
  const cartJson = getString(data, 'cart_json') ?? '[]';
  const nombre = getString(data, 'nombre') ?? '';
  const tipoEntrega = getString(data, 'tipo_entrega') ?? 'delivery';
  const direccion = getString(data, 'direccion') ?? '';
  const referencia = getString(data, 'referencia') ?? '';

  if (!nombre.trim()) return construirEntrega(cartJson, 'Escribe tu nombre completo.');
  if (tipoEntrega === 'delivery' && !direccion.trim()) {
    return construirEntrega(cartJson, 'Escribe la direccion de delivery.');
  }

  const items = parseCart(cartJson);
  if (tipoEntrega === 'recojo' && carritoIncluyePromoSoloDelivery(items)) {
    return construirEntrega(
      cartJson,
      'La promo de pollo entero + gaseosa es solo para delivery. Quita ese producto o elige delivery.',
    );
  }

  const entrega = { nombre, tipo_entrega: tipoEntrega, direccion, referencia };
  return construirPago(cartJson, JSON.stringify(entrega));
}

// ---------- PAGO ----------

function construirPago(cartJson: string, entregaJson: string, errorMensaje = ''): ScreenResponse {
  const { total } = calcularCarrito(parseCart(cartJson));
  return {
    screen: 'PAGO',
    data: { cart_json: cartJson, entrega_json: entregaJson, total_texto: `Total a pagar: S/${total}`, error_mensaje: errorMensaje },
  };
}

function manejarPago(data: Record<string, unknown>): ScreenResponse {
  const cartJson = getString(data, 'cart_json') ?? '[]';
  const entregaJson = getString(data, 'entrega_json') ?? '{}';
  const metodo = getString(data, 'metodo') ?? '';
  const items = parseCart(cartJson);
  const { total } = calcularCarrito(items);

  // entrega_json viaja por el cliente: se revalida aqui, no solo al crearlo en
  // ENTREGA, para que un valor manipulado a mano no se cuele saltandose, por
  // ejemplo, la regla de "promo solo delivery".
  if (!parseEntrega(entregaJson, items)) {
    return construirEntrega(cartJson, 'Revisa los datos de entrega antes de continuar.');
  }

  if (!metodo) return construirPago(cartJson, entregaJson, 'Elige un metodo de pago.');

  let pago: Record<string, unknown>;

  if (metodo === 'yape_plin') {
    const comprobante = data.comprobante;
    const tieneComprobante = Array.isArray(comprobante) && comprobante.length > 0;
    if (!tieneComprobante) return construirPago(cartJson, entregaJson, 'Adjunta la foto del comprobante de pago.');
    pago = { metodo, comprobante_adjunto: true };
  } else if (metodo === 'efectivo') {
    const billete = getNumber(data, 'billete');
    if (billete === undefined) return construirPago(cartJson, entregaJson, 'Indica con que billete pagas.');
    const { vuelto, alcanza } = calcularVuelto(total, billete);
    if (!alcanza) return construirPago(cartJson, entregaJson, `El monto debe ser igual o mayor a S/${total}.`);
    pago = { metodo, billete, vuelto };
  } else if (metodo === 'tarjeta') {
    pago = { metodo };
  } else {
    return construirPago(cartJson, entregaJson, 'Metodo de pago invalido.');
  }

  return construirResumen(cartJson, entregaJson, JSON.stringify(pago));
}

// ---------- RESUMEN ----------

function construirResumen(cartJson: string, entregaJson: string, pagoJson: string): ScreenResponse {
  const items = parseCart(cartJson);
  const { lines, total } = calcularCarrito(items);
  // manejarPago ya valido entrega_json antes de llegar aqui; se vuelve a
  // comprobar por si esta funcion se llama alguna vez desde otro lado.
  const entrega = parseEntrega(entregaJson, items) ?? { nombre: '', tipo_entrega: 'recojo' as const, direccion: '', referencia: '' };
  const pago = JSON.parse(pagoJson) as Record<string, unknown>;

  const lineasTexto = lines
    .map((line) => {
      const detalle = describirLinea(line);
      return `${line.item.cantidad} x ${line.producto.nombre}${detalle ? ` (${detalle})` : ''} - S/${line.subtotal}`;
    })
    .join('\n');

  const entregaTexto =
    entrega.tipo_entrega === 'delivery'
      ? `Delivery a: ${entrega.direccion}${entrega.referencia ? ` (${entrega.referencia})` : ''}`
      : 'Recojo en local';

  const resumen = [`*Pedido de ${entrega.nombre}*`, lineasTexto, `Total: S/${total}`, entregaTexto, `Pago: ${pago.metodo}`].join(
    '\n\n',
  );

  return {
    screen: 'RESUMEN',
    data: { resumen_texto: resumen, cart_json: cartJson, entrega_json: entregaJson, pago_json: pagoJson },
  };
}

// ---------- Dispatcher ----------

export function handleFlowAction(body: FlowRequestBody): ScreenResponse | { data: { status: string } } {
  if (body.action === 'ping') return { data: { status: 'active' } };

  const data = body.data ?? {};

  if (body.action === 'INIT') {
    return construirMenu(getString(data, 'cart_json') ?? '[]');
  }

  if (body.action === 'BACK') {
    // Reconstruye la MISMA pantalla a la que WhatsApp esta volviendo, con los
    // datos que venga incluyendo (puede venir sin cart_json segun el cliente;
    // en ese caso se muestra esa pantalla con carrito vacio en vez de, como
    // antes, mandar siempre al MENU sin importar de donde volvia el usuario).
    const cartJson = getString(data, 'cart_json') ?? '[]';
    switch (body.screen) {
      case 'CATEGORIA': {
        const categoriaId = getString(data, 'categoria_id') ?? '';
        return categoriaId ? construirCategoria(categoriaId, cartJson) : construirMenu(cartJson);
      }
      case 'CARRITO':
        return construirCarrito(cartJson);
      case 'ENTREGA':
        return construirEntrega(cartJson);
      case 'PAGO':
        return construirPago(cartJson, getString(data, 'entrega_json') ?? '{}');
      default:
        return construirMenu(cartJson);
    }
  }

  switch (body.screen) {
    case 'MENU':
      return manejarMenu(data);
    case 'CATEGORIA':
      return manejarCategoria(data);
    case 'PRODUCTO':
      return manejarProducto(data);
    case 'CARRITO':
      return manejarCarrito(data);
    case 'ENTREGA':
      return manejarEntrega(data);
    case 'PAGO':
      return manejarPago(data);
    default:
      return construirMenu('[]');
  }
}
