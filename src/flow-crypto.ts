import { createDecipheriv, createCipheriv, privateDecrypt, constants } from 'node:crypto';

const TAG_LENGTH = 16; // 128 bits, formato AES-GCM de WhatsApp Flows

export interface EncryptedFlowRequest {
  encrypted_flow_data: string;
  encrypted_aes_key: string;
  initial_vector: string;
}

export interface DecryptedFlowRequest {
  decryptedBody: unknown;
  aesKey: Buffer;
  iv: Buffer;
}

export function decryptFlowRequest(
  body: EncryptedFlowRequest,
  privateKeyPem: string,
): DecryptedFlowRequest {
  const aesKey = privateDecrypt(
    {
      key: privateKeyPem,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(body.encrypted_aes_key, 'base64'),
  );

  const iv = Buffer.from(body.initial_vector, 'base64');
  const encrypted = Buffer.from(body.encrypted_flow_data, 'base64');
  const ciphertext = encrypted.subarray(0, -TAG_LENGTH);
  const authTag = encrypted.subarray(-TAG_LENGTH);

  const decipher = createDecipheriv('aes-128-gcm', aesKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

  return { decryptedBody: JSON.parse(decrypted.toString('utf8')), aesKey, iv };
}

// La respuesta se cifra con el IV invertido bit a bit (XOR con 0xFF cada byte),
// tal como pide la documentacion de WhatsApp Flows.
export function encryptFlowResponse(payload: unknown, aesKey: Buffer, iv: Buffer): string {
  const flippedIv = Buffer.from(iv.map((byte) => byte ^ 0xff));
  const cipher = createCipheriv('aes-128-gcm', aesKey, flippedIv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([encrypted, authTag]).toString('base64');
}
