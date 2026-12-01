import { copyFileSync, cpSync } from 'node:fs';

copyFileSync('src/carta.json', 'dist/carta.json');
cpSync('src/fotos', 'dist/fotos', { recursive: true });
