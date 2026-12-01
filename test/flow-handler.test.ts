import { describe, expect, it } from 'vitest';
import { handleFlowAction } from '../src/flow-handler.js';

describe('handleFlowAction', () => {
  it('responde al ping de salud', () => {
    const result = handleFlowAction({ version: '3.0', action: 'ping' });
    expect(result).toEqual({ data: { status: 'active' } });
  });

  it('responde con la pantalla MENU al abrir el flow (INIT)', () => {
    const result = handleFlowAction({ version: '3.0', action: 'INIT', flow_token: 'abc' });
    expect(result).toEqual({ screen: 'MENU', data: {} });
  });
});
