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
  WHATSAPP_FLOW_PRIVATE_KEY: z.string().min(1),
});

const env = envSchema.parse(process.env);

export const config = {
  ...env,
  // El .env guarda la llave con los saltos de linea escapados como \n literal.
  WHATSAPP_FLOW_PRIVATE_KEY: env.WHATSAPP_FLOW_PRIVATE_KEY.replace(/\\n/g, '\n'),
};
