import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { config } from './config.js';
import { logger } from './logger.js';
import { isValidSignature } from './signature.js';
import { routeWebhookEvent } from './router.js';
import { decryptFlowRequest, encryptFlowResponse, type EncryptedFlowRequest } from './flow-crypto.js';
import { handleFlowAction, type FlowRequestBody } from './flow-handler.js';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: Buffer;
  }
}

export function buildServer() {
  // shortcut: disableRequestLogging evita que el log automático de Fastify incluya la
  // URL completa (con el verify_token en query string); está deprecado desde fastify@5
  // (se quita en fastify@6) a favor de logController, cuya API es más compleja de lo
  // que justifica este caso — revisar al subir de major.
  const app = Fastify({ loggerInstance: logger, disableRequestLogging: true });

  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    const buf = body as Buffer;
    req.rawBody = buf;
    if (buf.length === 0) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(buf.toString('utf8')));
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  app.get('/webhook', async (req, reply) => {
    const query = req.query as Record<string, string | undefined>;
    const mode = query['hub.mode'];
    const token = query['hub.verify_token'];
    const challenge = query['hub.challenge'];

    if (mode === 'subscribe' && token === config.WHATSAPP_VERIFY_TOKEN) {
      logger.info({ event: 'webhook_verified' });
      reply.code(200).send(challenge);
      return;
    }
    logger.warn({ event: 'webhook_verification_failed', mode });
    reply.code(403).send('Forbidden');
  });

  app.post('/webhook', async (req, reply) => {
    logger.info({ event: 'webhook_post_received' });
    const signatureHeader = req.headers['x-hub-signature-256'];
    const rawBody = req.rawBody ?? Buffer.alloc(0);

    if (
      typeof signatureHeader !== 'string' ||
      !isValidSignature(rawBody, signatureHeader, config.WHATSAPP_APP_SECRET)
    ) {
      logger.warn({ event: 'webhook_signature_invalid' });
      reply.code(403).send('Invalid signature');
      return;
    }

    // Meta espera un 200 rápido; el procesamiento sigue después de responder.
    reply.code(200).send('EVENT_RECEIVED');
    routeWebhookEvent(req.body).catch((err) => {
      logger.error({ event: 'route_webhook_event_failed', err });
    });
  });

  app.post('/flow', async (req, reply) => {
    logger.info({ event: 'flow_post_received' });
    const signatureHeader = req.headers['x-hub-signature-256'];
    const rawBody = req.rawBody ?? Buffer.alloc(0);

    if (
      typeof signatureHeader !== 'string' ||
      !isValidSignature(rawBody, signatureHeader, config.WHATSAPP_APP_SECRET)
    ) {
      // 432: codigo especifico de Meta para firma invalida en el endpoint del Flow.
      logger.warn({ event: 'flow_signature_invalid' });
      reply.code(432).send('Invalid signature');
      return;
    }

    try {
      const { decryptedBody, aesKey, iv } = decryptFlowRequest(
        req.body as EncryptedFlowRequest,
        config.WHATSAPP_FLOW_PRIVATE_KEY,
      );
      logger.info({ event: 'flow_action', action: (decryptedBody as FlowRequestBody).action });

      const responsePayload = handleFlowAction(decryptedBody as FlowRequestBody);
      const encryptedResponse = encryptFlowResponse(responsePayload, aesKey, iv);

      reply.header('Content-Type', 'text/plain').code(200).send(encryptedResponse);
    } catch (err) {
      // 421: codigo especifico de Meta para forzar que el cliente vuelva a
      // descargar la llave publica y reintente (fallo de desencriptado).
      logger.warn({ event: 'flow_decryption_failed', err });
      reply.code(421).send('Decryption failed');
    }
  });

  return app;
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const app = buildServer();
  app.listen({ port: config.PORT, host: '0.0.0.0' }).then(() => {
    logger.info({ event: 'server_started', port: config.PORT });
  });
}
