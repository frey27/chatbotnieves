import { createCipheriv, createDecipheriv, generateKeyPairSync, publicEncrypt, randomBytes, constants } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptFlowRequest, encryptFlowResponse, type EncryptedFlowRequest } from '../src/flow-crypto.js';

function makeKeyPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
}

function buildEncryptedRequest(publicKeyPem: string, payload: unknown) {
  const aesKey = randomBytes(16);
  const iv = randomBytes(16);

  const cipher = createCipheriv('aes-128-gcm', aesKey, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const encryptedAesKey = publicEncrypt(
    { key: publicKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    aesKey,
  );

  const body: EncryptedFlowRequest = {
    encrypted_flow_data: Buffer.concat([encrypted, authTag]).toString('base64'),
    encrypted_aes_key: encryptedAesKey.toString('base64'),
    initial_vector: iv.toString('base64'),
  };

  return { body, aesKey, iv };
}

describe('decryptFlowRequest / encryptFlowResponse (ida y vuelta)', () => {
  it('descifra una peticion armada como la armaria WhatsApp', () => {
    const { publicKey, privateKey } = makeKeyPair();
    const payload = { version: '3.0', action: 'ping' };
    const { body } = buildEncryptedRequest(publicKey, payload);

    const result = decryptFlowRequest(body, privateKey);

    expect(result.decryptedBody).toEqual(payload);
  });

  it('la respuesta cifrada se puede descifrar invirtiendo el IV de vuelta', () => {
    const { publicKey, privateKey } = makeKeyPair();
    const { body, aesKey, iv } = buildEncryptedRequest(publicKey, { version: '3.0', action: 'ping' });
    const { aesKey: decryptedAesKey, iv: decryptedIv } = decryptFlowRequest(body, privateKey);
    expect(decryptedAesKey).toEqual(aesKey);
    expect(decryptedIv).toEqual(iv);

    const responsePayload = { data: { status: 'active' } };
    const encryptedResponseB64 = encryptFlowResponse(responsePayload, aesKey, iv);

    // Para descifrar la respuesta, el cliente invierte el IV de vuelta (XOR 0xFF de nuevo).
    const flippedIv = Buffer.from(iv.map((b) => b ^ 0xff));
    const encryptedResponse = Buffer.from(encryptedResponseB64, 'base64');
    const ciphertext = encryptedResponse.subarray(0, -16);
    const authTag = encryptedResponse.subarray(-16);

    const decipher = createDecipheriv('aes-128-gcm', aesKey, flippedIv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    expect(JSON.parse(decrypted.toString('utf8'))).toEqual(responsePayload);
  });

  it('lanza un error si el cuerpo fue alterado (tag de autenticacion invalido)', () => {
    const { publicKey, privateKey } = makeKeyPair();
    const { body } = buildEncryptedRequest(publicKey, { version: '3.0', action: 'ping' });

    const tamperedBytes = Buffer.from(body.encrypted_flow_data, 'base64');
    tamperedBytes[0] = (tamperedBytes[0] ?? 0) ^ 0xff;
    const tampered: EncryptedFlowRequest = {
      ...body,
      encrypted_flow_data: tamperedBytes.toString('base64'),
    };

    expect(() => decryptFlowRequest(tampered, privateKey)).toThrow();
  });
});
