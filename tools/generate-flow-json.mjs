// Genera flow/flow.json a partir de la carta, para no repetir a mano los
// bloques de texto/JSON que se repiten entre pantallas (ver docs/RUNBOOK.md).
import { writeFileSync, readFileSync } from 'node:fs';

const QR_PLACEHOLDER_B64 = readFileSync('flow/qr_placeholder.b64.txt', 'utf8').trim();
const ICONO_EFECTIVO_B64 = readFileSync('src/fotos/pago/efectivo.b64.txt', 'utf8').trim();
const ICONO_TARJETA_B64 = readFileSync('src/fotos/pago/tarjeta.b64.txt', 'utf8').trim();
const ICONO_YAPE_PLIN_B64 = readFileSync('src/fotos/pago/yape_plin.b64.txt', 'utf8').trim();

const HIDDEN_FIELDS_SCHEMA = {
  cart_json: { type: 'string', __example__: '[]' },
};

const LIST_ITEMS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      'main-content': {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          metadata: { type: 'string' },
        },
      },
      start: {
        type: 'object',
        properties: { image: { type: 'string' } },
      },
      'on-click-action': {
        type: 'object',
        properties: {
          name: { type: 'string' },
          payload: { type: 'object', properties: {} },
        },
      },
    },
  },
  __example__: [
    {
      id: 'octavo_pollo',
      'main-content': { title: '1/8 de pollo', metadata: 'S/13' },
      'on-click-action': { name: 'data_exchange', payload: {} },
    },
  ],
};

function footer(label, action, payload, extra = {}) {
  return { type: 'Footer', label, 'on-click-action': { name: action, payload }, ...extra };
}

function textHeading(text) {
  return { type: 'TextHeading', text };
}
function textBody(text, extra = {}) {
  return { type: 'TextBody', text, ...extra };
}
function textCaption(text, extra = {}) {
  return { type: 'TextCaption', text, ...extra };
}

// ---------- MENU ----------
const menuScreen = {
  id: 'MENU',
  title: 'Las Nieves',
  refresh_on_back: true,
  data: {
    ...HIDDEN_FIELDS_SCHEMA,
    list_items: LIST_ITEMS_SCHEMA,
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      {
        type: 'NavigationList',
        name: 'menu_list',
        label: '🍗 Las Nieves',
        description: '¿Qué te provoca hoy?',
        'list-items': '${data.list_items}',
      },
    ],
  },
};

// ---------- CATEGORIA ----------
const categoriaScreen = {
  id: 'CATEGORIA',
  title: 'Categoria',
  refresh_on_back: true,
  data: {
    ...HIDDEN_FIELDS_SCHEMA,
    categoria_id: { type: 'string', __example__: 'pollos' },
    categoria_nombre: { type: 'string', __example__: 'Pollos' },
    list_items: LIST_ITEMS_SCHEMA,
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      {
        type: 'NavigationList',
        name: 'categoria_list',
        label: '${data.categoria_nombre}',
        'list-items': '${data.list_items}',
      },
    ],
  },
};

// ---------- PRODUCTO ----------

const productoScreen = {
  id: 'PRODUCTO',
  title: 'Personaliza tu pedido',
  data: {
    ...HIDDEN_FIELDS_SCHEMA,
    producto_id: { type: 'string', __example__: 'octavo_pollo' },
    categoria_id: { type: 'string', __example__: 'pollos' },
    nombre: { type: 'string', __example__: '1/8 de pollo' },
    descripcion: { type: 'string', __example__: 'Incluye papas, ensalada y cremas.' },
    precio_texto: { type: 'string', __example__: 'S/13' },
    mostrar_foto: { type: 'boolean', __example__: false },
    foto_b64: { type: 'string', __example__: '' },
    mostrar_presa: { type: 'boolean', __example__: false },
    mostrar_cremas: { type: 'boolean', __example__: false },
    cremas_max_texto: { type: 'string', __example__: 'Elige hasta 5 cremas en total.' },
    mostrar_opciones: { type: 'boolean', __example__: false },
    opciones: {
      type: 'array',
      items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' } } },
      __example__: [{ id: 'Inca Kola', title: 'Inca Kola' }],
    },
    error_mensaje: { type: 'string', __example__: '' },
    boton_texto: { type: 'string', __example__: '➕ Agregar al pedido' },
    indice_edicion: { type: 'string', __example__: '' },
    cantidad_actual: { type: 'string', __example__: '1' },
    presa_actual: { type: 'string', __example__: '' },
    opcion_actual: { type: 'string', __example__: '' },
    cremas_actual: { type: 'string', __example__: '' },
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      {
        type: 'If',
        condition: '${data.mostrar_foto} == true',
        then: [{ type: 'Image', src: '${data.foto_b64}', width: 200, height: 200, 'scale-type': 'cover' }],
      },
      textHeading('${data.nombre}'),
      textBody('${data.descripcion}'),
      textBody('${data.precio_texto}'),
      {
        type: 'If',
        condition: '${data.error_mensaje} != \'\'',
        then: [textCaption('${data.error_mensaje}')],
      },
      {
        type: 'Dropdown',
        name: 'cantidad',
        label: 'Cantidad',
        required: true,
        'data-source': Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), title: String(i + 1) })),
        'init-value': '${data.cantidad_actual}',
      },
      {
        type: 'If',
        condition: '${data.mostrar_opciones} == true',
        then: [
          { type: 'Dropdown', name: 'opcion', label: 'Opcion', 'data-source': '${data.opciones}', 'init-value': '${data.opcion_actual}' },
        ],
      },
      {
        type: 'If',
        condition: '${data.mostrar_presa} == true',
        then: [
          {
            type: 'RadioButtonsGroup',
            name: 'presa',
            label: 'Presa',
            required: true,
            'data-source': [
              { id: 'pierna', title: '🍗 Pierna', color: '#FFDF00' },
              { id: 'pecho', title: '🍗 Pecho', color: '#FFDF00' },
            ],
            'init-value': '${data.presa_actual}',
          },
        ],
      },
      {
        type: 'If',
        condition: '${data.mostrar_cremas} == true',
        then: [
          textBody('${data.cremas_max_texto}'),
          { type: 'TextArea', name: 'cremas', label: '🧂 Cremas', 'max-length': 200, 'init-value': '${data.cremas_actual}' },
        ],
      },
      {
        type: 'If',
        condition: '${data.indice_edicion} != \'\'',
        then: [
          {
            type: 'EmbeddedLink',
            text: '🗑️ Quitar este producto del carrito',
            'on-click-action': {
              name: 'data_exchange',
              payload: {
                accion: 'quitar_del_carrito',
                producto_id: '${data.producto_id}',
                indice_edicion: '${data.indice_edicion}',
                cart_json: '${data.cart_json}',
              },
            },
          },
        ],
      },
      footer('${data.boton_texto}', 'data_exchange', {
        accion: 'agregar',
        producto_id: '${data.producto_id}',
        categoria_id: '${data.categoria_id}',
        cart_json: '${data.cart_json}',
        indice_edicion: '${data.indice_edicion}',
        cantidad: '${form.cantidad}',
        opcion: '${form.opcion}',
        presa: '${form.presa}',
        cremas: '${form.cremas}',
      }),
    ],
  },
};

// ---------- CARRITO ----------
// Es una lista (como el menu) para poder mostrar la foto de cada producto al
// costado — tocar una linea la quita del carrito. "Seguir agregando" y
// "Continuar" van como items mas de la misma lista (NavigationList no admite
// Footer ni otros componentes en la misma pantalla).
const carritoScreen = {
  id: 'CARRITO',
  title: 'Tu carrito',
  refresh_on_back: true,
  data: {
    ...HIDDEN_FIELDS_SCHEMA,
    list_items: LIST_ITEMS_SCHEMA,
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      {
        type: 'NavigationList',
        name: 'carrito_list',
        label: '🛒 Tu pedido',
        description: 'Toca un producto para quitarlo.',
        'list-items': '${data.list_items}',
      },
    ],
  },
};

// ---------- ENTREGA ----------
const entregaScreen = {
  id: 'ENTREGA',
  title: 'Entrega',
  refresh_on_back: true,
  data: {
    ...HIDDEN_FIELDS_SCHEMA,
    total_texto: { type: 'string', __example__: 'Total productos: S/13' },
    error_mensaje: { type: 'string', __example__: '' },
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      textHeading('Donde lo recibes?'),
      {
        type: 'If',
        condition: '${data.error_mensaje} != \'\'',
        then: [textCaption('${data.error_mensaje}')],
      },
      { type: 'TextInput', name: 'nombre', label: 'Nombre completo', required: true, 'input-type': 'text' },
      {
        type: 'RadioButtonsGroup',
        name: 'tipo_entrega',
        label: 'Tipo de entrega',
        required: true,
        'data-source': [
          { id: 'delivery', title: '🛵 Delivery', color: '#1E88E5' },
          { id: 'recojo', title: '🏠 Recojo en local', color: '#FB8C00' },
        ],
        'init-value': 'delivery',
      },
      {
        type: 'If',
        condition: "${form.tipo_entrega} == 'delivery'",
        then: [{ type: 'TextInput', name: 'direccion', label: 'Direccion', required: true, 'input-type': 'text' }],
      },
      { type: 'TextArea', name: 'referencia', label: 'Nota' },
      textBody('${data.total_texto}'),
      footer('✅ Continuar', 'data_exchange', {
        accion: 'continuar',
        cart_json: '${data.cart_json}',
        nombre: '${form.nombre}',
        tipo_entrega: '${form.tipo_entrega}',
        direccion: '${form.direccion}',
        referencia: '${form.referencia}',
      }),
    ],
  },
};

// ---------- PAGO ----------
const pagoScreen = {
  id: 'PAGO',
  title: 'Pago',
  refresh_on_back: true,
  data: {
    ...HIDDEN_FIELDS_SCHEMA,
    entrega_json: { type: 'string', __example__: '{}' },
    total_texto: { type: 'string', __example__: 'Total a pagar: S/13' },
    error_mensaje: { type: 'string', __example__: '' },
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      textHeading('Como vas a pagar?'),
      textBody('${data.total_texto}'),
      {
        type: 'If',
        condition: '${data.error_mensaje} != \'\'',
        then: [textCaption('${data.error_mensaje}')],
      },
      {
        type: 'RadioButtonsGroup',
        name: 'metodo',
        label: 'Metodo de pago',
        required: true,
        'data-source': [
          { id: 'yape_plin', title: '💜 Yape / Plin', image: ICONO_YAPE_PLIN_B64 },
          { id: 'efectivo', title: '💵 Efectivo', image: ICONO_EFECTIVO_B64 },
          { id: 'tarjeta', title: '💳 Tarjeta', image: ICONO_TARJETA_B64 },
        ],
      },
      {
        type: 'If',
        condition: "${form.metodo} == 'yape_plin'",
        then: [
          { type: 'Image', src: QR_PLACEHOLDER_B64, width: 150, height: 150, 'scale-type': 'contain' },
          textCaption('QR de muestra (provisional) — se reemplaza por el real del negocio mas adelante.'),
          {
            type: 'PhotoPicker',
            name: 'comprobante',
            label: 'Comprobante de pago',
            description: 'Adjunta una foto legible del pago.',
            'photo-source': 'gallery',
            'min-uploaded-photos': 1,
            'max-uploaded-photos': 1,
          },
        ],
      },
      {
        type: 'If',
        condition: "${form.metodo} == 'efectivo'",
        then: [
          textBody('Paga al recibir tu pedido.'),
          { type: 'TextInput', name: 'billete', label: 'Billete (S/)', required: true, 'input-type': 'number' },
        ],
      },
      {
        type: 'If',
        condition: "${form.metodo} == 'tarjeta'",
        then: [
          textBody('Pago contraentrega con POS.'),
          textCaption('El repartidor llevara el POS. No se realizara ningun cobro ahora.'),
        ],
      },
      footer('✅ Continuar', 'data_exchange', {
        accion: 'continuar',
        cart_json: '${data.cart_json}',
        entrega_json: '${data.entrega_json}',
        metodo: '${form.metodo}',
        comprobante: '${form.comprobante}',
        billete: '${form.billete}',
      }),
    ],
  },
};

// ---------- RESUMEN ----------
const resumenScreen = {
  id: 'RESUMEN',
  title: 'Resumen',
  terminal: true,
  success: true,
  data: {
    resumen_texto: { type: 'string', __example__: 'Pedido: 1 x 1/8 de pollo' },
    cart_json: { type: 'string', __example__: '[]' },
    entrega_json: { type: 'string', __example__: '{}' },
    pago_json: { type: 'string', __example__: '{}' },
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      textHeading('Todo listo para confirmar'),
      textBody('${data.resumen_texto}'),
      footer('✅ Confirmar pedido', 'complete', {
        cart_json: '${data.cart_json}',
        entrega_json: '${data.entrega_json}',
        pago_json: '${data.pago_json}',
      }),
    ],
  },
};

const flow = {
  version: '7.3',
  data_api_version: '4.0',
  // Solo rutas hacia adelante (DAG): Meta rechaza cualquier ciclo o ruta hacia
  // atras en routing_model, aunque en tiempo real el servidor si vuelva a una
  // pantalla anterior via data_exchange (ver docs/RUNBOOK.md).
  routing_model: {
    MENU: ['CATEGORIA', 'PRODUCTO', 'CARRITO'],
    CATEGORIA: ['PRODUCTO', 'CARRITO'],
    PRODUCTO: ['CARRITO'],
    CARRITO: ['ENTREGA'],
    ENTREGA: ['PAGO'],
    PAGO: ['RESUMEN'],
    RESUMEN: [],
  },
  screens: [menuScreen, categoriaScreen, productoScreen, carritoScreen, entregaScreen, pagoScreen, resumenScreen],
};

writeFileSync('flow/flow.json', JSON.stringify(flow, null, 2) + '\n');
console.log('flow/flow.json generado');
