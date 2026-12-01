import { describe, expect, it, vi } from 'vitest';
import { routeWebhookEvent } from '../src/router.js';

function textMessagePayload(from: string) {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              messages: [{ from, type: 'text', text: { body: 'hola' } }],
            },
          },
        ],
      },
    ],
  };
}

describe('routeWebhookEvent', () => {
  it('envía el mensaje de bienvenida con flow cuando llega un mensaje de texto', async () => {
    const sendFlowWelcomeMessage = vi.fn().mockResolvedValue(undefined);
    await routeWebhookEvent(textMessagePayload('51999999999'), { sendFlowWelcomeMessage });
    expect(sendFlowWelcomeMessage).toHaveBeenCalledWith('51999999999');
    expect(sendFlowWelcomeMessage).toHaveBeenCalledTimes(1);
  });

  it('ignora eventos sin messages (p. ej. actualizaciones de estado)', async () => {
    const sendFlowWelcomeMessage = vi.fn();
    await routeWebhookEvent(
      { entry: [{ changes: [{ value: { statuses: [{ status: 'delivered' }] } }] }] },
      { sendFlowWelcomeMessage },
    );
    expect(sendFlowWelcomeMessage).not.toHaveBeenCalled();
  });

  it('no envía el flow de bienvenida cuando llega un nfm_reply (Etapa 5)', async () => {
    const sendFlowWelcomeMessage = vi.fn();
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: '51999999999',
                    type: 'interactive',
                    interactive: { type: 'nfm_reply', nfm_reply: { response_json: '{}' } },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    await routeWebhookEvent(payload, { sendFlowWelcomeMessage });
    expect(sendFlowWelcomeMessage).not.toHaveBeenCalled();
  });
});
