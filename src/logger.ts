import pino from 'pino';

// No se loguean campos con datos personales (nombre, teléfono, texto del mensaje, dirección):
// los eventos solo registran el tipo de evento, nunca el contenido ni el remitente.
export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
});
