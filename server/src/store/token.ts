import { createHash, randomBytes } from 'node:crypto';

/** Tokens are only ever stored hashed. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(24).toString('base64url');
