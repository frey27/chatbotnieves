import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isValidSignature } from '../src/signature.js';

describe('isValidSignature', () => {
  const secret = 'test-secret';
  const rawBody = Buffer.from(JSON.stringify({ hello: 'world' }));

  it('acepta una firma correcta', () => {
    const signature = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
    expect(isValidSignature(rawBody, signature, secret)).toBe(true);
  });

  it('rechaza una firma con secreto incorrecto', () => {
    const signature = `sha256=${createHmac('sha256', 'otro-secreto').update(rawBody).digest('hex')}`;
    expect(isValidSignature(rawBody, signature, secret)).toBe(false);
  });

  it('rechaza cuando no hay header de firma', () => {
    expect(isValidSignature(rawBody, undefined, secret)).toBe(false);
  });

  it('rechaza un header sin el prefijo sha256=', () => {
    expect(isValidSignature(rawBody, 'abc123', secret)).toBe(false);
  });

  it('rechaza cuando el cuerpo fue modificado tras firmar', () => {
    const signature = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
    const tamperedBody = Buffer.from(JSON.stringify({ hello: 'mundo' }));
    expect(isValidSignature(tamperedBody, signature, secret)).toBe(false);
  });
});
