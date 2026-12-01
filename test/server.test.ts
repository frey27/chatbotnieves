import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { buildServer } from '../src/server.js';

describe('GET /webhook (verificación de Meta)', () => {
  it('responde con el challenge cuando el token es correcto', async () => {
    const app = buildServer();
    const res = await app.inject({
      method: 'GET',
      url: `/webhook?hub.mode=subscribe&hub.verify_token=${config.WHATSAPP_VERIFY_TOKEN}&hub.challenge=123456`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('123456');
  });

  it('responde 403 cuando el token es incorrecto', async () => {
    const app = buildServer();
    const res = await app.inject({
      method: 'GET',
      url: '/webhook?hub.mode=subscribe&hub.verify_token=malo&hub.challenge=123456',
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('POST /webhook (firma)', () => {
  it('rechaza una petición sin firma válida', async () => {
    const app = buildServer();
    const res = await app.inject({
      method: 'POST',
      url: '/webhook',
      payload: { entry: [] },
      headers: { 'x-hub-signature-256': 'sha256=0000' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('acepta una petición con firma válida y responde EVENT_RECEIVED', async () => {
    const app = buildServer();
    // Sin "messages" para no disparar el envío real del flow de bienvenida.
    const payload = { entry: [{ changes: [{ value: { statuses: [{ status: 'delivered' }] } }] }] };
    const rawBody = Buffer.from(JSON.stringify(payload));
    const signature = `sha256=${createHmac('sha256', config.WHATSAPP_APP_SECRET).update(rawBody).digest('hex')}`;

    const res = await app.inject({
      method: 'POST',
      url: '/webhook',
      payload: rawBody,
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signature,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('EVENT_RECEIVED');
  });
});

describe('POST /flow (firma)', () => {
  it('responde 432 (codigo especifico de Meta) ante una firma invalida', async () => {
    const app = buildServer();
    const res = await app.inject({
      method: 'POST',
      url: '/flow',
      payload: { encrypted_flow_data: 'x', encrypted_aes_key: 'y', initial_vector: 'z' },
      headers: { 'x-hub-signature-256': 'sha256=0000' },
    });
    expect(res.statusCode).toBe(432);
  });
});
