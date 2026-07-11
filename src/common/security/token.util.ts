import { createHash, randomBytes } from 'crypto';

export function generatePlainToken(byteLength = 32) {
  return randomBytes(byteLength).toString('hex');
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
