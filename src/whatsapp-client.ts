import { randomUUID } from 'node:crypto';
import { config } from './config.js';

// shortcut: versión de Graph API fijada a la que Meta mostraba al momento de armar
// esta app (ver captura del wizard "Get Started"); subir cuando Meta deprecie v25.0.
const GRAPH_API_VERSION = 'v25.0';

export async function sendFlowWelcomeMessage(to: string): Promise<void> {
  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'flow',
      body: { text: '¡Haz tu pedido rápidamente! 👉 Toca el botón para ver las opciones.' },
      action: {
        name: 'flow',
        parameters: {
          flow_message_version: '3',
          flow_token: randomUUID(),
          flow_id: config.WHATSAPP_FLOW_ID,
          flow_cta: 'Ver opciones',
          flow_action: 'data_exchange',
          mode: config.WHATSAPP_FLOW_MODE,
        },
      },
    },
  };

  const res = await fetch(
    `https://graph.facebook.com/${GRAPH_API_VERSION}/${config.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );

  if (!res.ok) {
    // No se incluye el cuerpo crudo de la respuesta: puede traer de vuelta datos
    // de la petición (p. ej. el número de teléfono destino) y terminaría en logs.
    // Solo se usan los campos de diagnóstico de Meta pensados para desarrolladores.
    let detail = `status ${res.status}`;
    try {
      const parsed = (await res.json()) as { error?: { code?: number; type?: string; fbtrace_id?: string } };
      if (parsed.error) {
        const { code, type, fbtrace_id } = parsed.error;
        detail = `status ${res.status}, code ${code ?? '?'}, type ${type ?? '?'}, fbtrace_id ${fbtrace_id ?? '?'}`;
      }
    } catch {
      // cuerpo no era JSON; nos quedamos solo con el status
    }
    throw new Error(`WhatsApp API respondió con error: ${detail}`);
  }
}
