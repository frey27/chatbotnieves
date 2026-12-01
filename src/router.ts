import { logger } from './logger.js';
import { sendFlowWelcomeMessage as defaultSendFlowWelcomeMessage } from './whatsapp-client.js';

interface IncomingMessage {
  from: string;
  type: string;
  interactive?: { type: string; nfm_reply?: { response_json: string } };
}

interface WebhookBody {
  entry?: Array<{
    changes?: Array<{
      value?: { messages?: IncomingMessage[] };
    }>;
  }>;
}

interface RouterDeps {
  sendFlowWelcomeMessage: (to: string) => Promise<void>;
}

const defaultDeps: RouterDeps = {
  sendFlowWelcomeMessage: defaultSendFlowWelcomeMessage,
};

// Punto único de entrada para los eventos del webhook. Separado del servidor
// para poder, más adelante, reenviar ciertos eventos a otro servicio sin tocar Fastify.
export async function routeWebhookEvent(body: unknown, deps: RouterDeps = defaultDeps): Promise<void> {
  const entries = (body as WebhookBody)?.entry ?? [];

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const message = change.value?.messages?.[0];
      if (!message) continue; // actualizaciones de estado (delivered/read), nada que hacer

      if (message.type === 'text') {
        logger.info({ event: 'incoming_text_message' });
        await deps.sendFlowWelcomeMessage(message.from);
        continue;
      }

      if (message.type === 'interactive' && message.interactive?.type === 'nfm_reply') {
        logger.info({ event: 'incoming_nfm_reply' });
        // TODO (Etapa 5): procesar message.interactive.nfm_reply.response_json y enviar el resumen del pedido.
        continue;
      }

      logger.info({ event: 'incoming_message_ignored', messageType: message.type });
    }
  }
}
