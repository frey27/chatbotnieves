import { describe, expect, it } from 'vitest';
import { handleFlowAction } from '../src/flow-handler.js';

describe('handleFlowAction', () => {
  it('responde al ping de salud', () => {
    expect(handleFlowAction({ version: '3.0', action: 'ping' })).toEqual({ data: { status: 'active' } });
  });

  it('INIT muestra el MENU con la promo y las categorias', () => {
    const result = handleFlowAction({ version: '3.0', action: 'INIT' }) as { screen: string; data: Record<string, unknown> };
    expect(result.screen).toBe('MENU');
    const items = result.data.list_items as Array<{ id: string }>;
    expect(items.map((i) => i.id)).toContain('promo_entero_gaseosa');
    expect(items.map((i) => i.id)).toContain('pollos');
  });

  it('recorre el flujo completo: menu -> categoria -> producto -> carrito -> entrega -> pago -> resumen', () => {
    // MENU -> CATEGORIA (pollos)
    let res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'MENU',
      data: { selected: 'categoria:pollos', cart_json: '[]' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('CATEGORIA');

    // CATEGORIA -> PRODUCTO (1/4 de pollo, requiere presa)
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'CATEGORIA',
      data: { selected: 'producto:cuarto_pollo', categoria_id: 'pollos', cart_json: '[]' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('PRODUCTO');
    expect(res.data.mostrar_presa).toBe(true);

    // PRODUCTO sin presa -> error, se queda en PRODUCTO
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'PRODUCTO',
      data: { producto_id: 'cuarto_pollo', categoria_id: 'pollos', cart_json: '[]', cantidad: '1' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('PRODUCTO');
    expect(res.data.error_mensaje).toMatch(/presa/i);

    // PRODUCTO con presa -> se agrega, vuelve al MENU principal (sigue comprando)
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'PRODUCTO',
      data: { producto_id: 'cuarto_pollo', categoria_id: 'pollos', cart_json: '[]', cantidad: '1', presa: 'pierna' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('MENU');
    const cartJson = res.data.cart_json as string;
    expect(JSON.parse(cartJson)).toHaveLength(1);

    // MENU -> ver carrito -> CARRITO
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'MENU',
      data: { selected: 'ver_carrito', cart_json: cartJson },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('CARRITO');
    expect((res.data.list_items as Array<{ id: string }>).some((i) => i.id === 'continuar')).toBe(true);

    // CARRITO -> continuar -> ENTREGA
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'CARRITO',
      data: { selected: 'continuar', cart_json: cartJson },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('ENTREGA');

    // ENTREGA -> continuar (recojo, sin promo) -> PAGO
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'ENTREGA',
      data: { cart_json: cartJson, nombre: 'Maria Perez', tipo_entrega: 'recojo', referencia: '' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('PAGO');
    const entregaJson = res.data.entrega_json as string;

    // PAGO efectivo con monto insuficiente -> error
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'PAGO',
      data: { cart_json: cartJson, entrega_json: entregaJson, metodo: 'efectivo', billete: '10' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('PAGO');
    expect(res.data.error_mensaje).toMatch(/igual o mayor/);

    // PAGO efectivo con monto suficiente -> RESUMEN
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'PAGO',
      data: { cart_json: cartJson, entrega_json: entregaJson, metodo: 'efectivo', billete: '50' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('RESUMEN');
    expect(res.data.resumen_texto).toContain('Maria Perez');
    expect(res.data.resumen_texto).toContain('Recojo en local');
  });

  it('rechaza la promo si se elige recojo', () => {
    const cartJson = JSON.stringify([{ productoId: 'promo_entero_gaseosa', cantidad: 1 }]);
    const res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'ENTREGA',
      data: { cart_json: cartJson, nombre: 'Maria', tipo_entrega: 'recojo' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('ENTREGA');
    expect(res.data.error_mensaje).toMatch(/solo para delivery/);
  });

  it('BACK reconstruye la pantalla de la que se vuelve, no siempre el MENU', () => {
    const cartJson = JSON.stringify([{ productoId: 'octavo_pollo', cantidad: 2 }]);

    const res = handleFlowAction({
      version: '3.0',
      action: 'BACK',
      screen: 'CARRITO',
      data: { cart_json: cartJson },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('CARRITO');
    const continuarItem = (res.data.list_items as Array<{ id: string; 'main-content': { metadata?: string } }>).find(
      (i) => i.id === 'continuar',
    );
    expect(continuarItem?.['main-content'].metadata).toBe('Total: S/26');
  });

  it('tocar una linea del carrito abre PRODUCTO precargado para editarla (ya no la borra directo)', () => {
    const cartJson = JSON.stringify([
      { productoId: 'octavo_pollo', cantidad: 1 },
      { productoId: 'gaseosa_1l', cantidad: 1, opcion: 'Inca Kola' },
    ]);

    let res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'MENU',
      data: { selected: 'ver_carrito', cart_json: cartJson },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('CARRITO');
    // 2 productos + "seguir agregando" + "continuar"
    expect((res.data.list_items as unknown[]).length).toBe(4);

    // Tocar la linea 0 (octavo_pollo) -> PRODUCTO precargado, no borra nada todavia
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'CARRITO',
      data: { editar_indice: '0', producto_id: 'octavo_pollo', cart_json: cartJson },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('PRODUCTO');
    expect(res.data.indice_edicion).toBe('0');
    expect(res.data.cantidad_actual).toBe('1');
    expect(res.data.boton_texto).toBe('💾 Guardar cambios');
    expect(JSON.parse(res.data.cart_json as string)).toHaveLength(2); // nada se borro aun

    // Guardar cambios con otra cantidad -> reemplaza la linea 0, vuelve al CARRITO
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'PRODUCTO',
      data: { producto_id: 'octavo_pollo', cart_json: cartJson, indice_edicion: '0', cantidad: '3' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('CARRITO');
    const cartTrasEditar = JSON.parse(res.data.cart_json as string);
    expect(cartTrasEditar).toHaveLength(2);
    expect(cartTrasEditar[0]).toMatchObject({ productoId: 'octavo_pollo', cantidad: 3 });

    // Desde la edicion, "quitar este producto" si lo elimina
    res = handleFlowAction({
      version: '3.0',
      action: 'data_exchange',
      screen: 'PRODUCTO',
      data: { producto_id: 'octavo_pollo', cart_json: res.data.cart_json as string, indice_edicion: '0', accion: 'quitar_del_carrito' },
    }) as { screen: string; data: Record<string, unknown> };
    expect(res.screen).toBe('CARRITO');
    expect(JSON.parse(res.data.cart_json as string)).toHaveLength(1);
  });
});
