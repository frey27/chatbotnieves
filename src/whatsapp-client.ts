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
      body: { text: 'Hola, ¿qué tal? Toca el botón para hacer tu pedido.' },
      action: {
        name: 'flow',
        parameters: {
          flow_message_version: '3',
          flow_token: randomUUID(),
          flow_id: config.WHATSAPP_FLOW_ID,
          flow_cta: 'Hacer pedido',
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
    const errorBody = await res.text();
    throw new Error(`WhatsApp API respondió ${res.status}: ${errorBody}`);
  }
}
