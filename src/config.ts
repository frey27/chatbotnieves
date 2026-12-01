import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  WHATSAPP_VERIFY_TOKEN: z.string().min(1),
  WHATSAPP_APP_SECRET: z.string().min(1),
  WHATSAPP_ACCESS_TOKEN: z.string().min(1),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1),
  WHATSAPP_FLOW_ID: z.string().min(1),
  WHATSAPP_FLOW_MODE: z.enum(['draft', 'published']).default('draft'),
  WHATSAPP_FLOW_PRIVATE_KEY_B64: z.string().min(1),
});

const env = envSchema.parse(process.env);

export const config = {
  ...env,
  // Se guarda en Base64 (en vez del PEM con \n escapados) porque es texto plano sin
  // caracteres especiales: no se corrompe al copiar y pegar en un campo de formulario.
  WHATSAPP_FLOW_PRIVATE_KEY: Buffer.from(env.WHATSAPP_FLOW_PRIVATE_KEY_B64, 'base64').toString('utf8'),
};
