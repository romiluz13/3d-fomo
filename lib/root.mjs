import path from 'node:path';

export const ROOT = process.env.FOMO_ROOT ?? path.resolve(import.meta.dirname, '..');
