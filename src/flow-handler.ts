export interface FlowRequestBody {
  version: string;
  action: 'ping' | 'INIT' | 'BACK' | 'data_exchange';
  screen?: string;
  data?: Record<string, unknown>;
  flow_token?: string;
}

// La logica real del menu/carrito se arma en la Etapa 3; por ahora solo hay
// una pantalla placeholder (MENU) y el ping de salud que exige Meta.
export function handleFlowAction(body: FlowRequestBody): unknown {
  if (body.action === 'ping') {
    return { data: { status: 'active' } };
  }

  return { screen: 'MENU', data: {} };
}
