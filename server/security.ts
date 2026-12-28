import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json';

const ADMIN_EMAIL = 'nyirahabimanamarieclaire1@gmail.com';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

export const adminAuth = getAuth(adminApp);

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  requestId?: string;
}

// Ephemeral in-memory fallback key if CREDENTIAL_ENCRYPTION_KEY is unset
const EPHEMERAL_KEY = crypto.randomBytes(32);

function getEncryptionKey(): Buffer {
  const raw = process.env['CREDENTIAL_ENCRYPTION_KEY'];
  if (raw && raw.length >= 32) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  return EPHEMERAL_KEY;
}

/**
 * Encrypts sensitive broker credentials with AES-256-GCM before server-side vaulting.
 */
export function encryptSecret(plaintext: string): { ciphertext: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decryptSecret(payload: { ciphertext: string; iv: string; tag: string }): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(payload.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function attachRequestId(req: AuthRequest, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(incoming)
    ? incoming
    : crypto.randomUUID();
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export async function verifyBearerToken(token: string): Promise<DecodedIdToken | null> {
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing Bearer token', requestId: req.requestId });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const decoded = await verifyBearerToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token', requestId: req.requestId });
    return;
  }
  req.user = decoded;
  next();
}

export function isAdminUser(user?: DecodedIdToken): boolean {
  return Boolean(user && user.email_verified === true && user.email === ADMIN_EMAIL);
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!isAdminUser(req.user)) {
    res.status(403).json({ error: 'Forbidden: Administrator access required', requestId: req.requestId });
    return;
  }
  next();
}

export function getAllowedOrigins(): string[] {
  const envOrigins = (process.env['ALLOWED_ORIGINS'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const appUrl = process.env['APP_URL']?.trim();
  const list = new Set<string>(envOrigins);
  if (appUrl) list.add(appUrl);
  list.add('http://localhost:3000');
  list.add('http://127.0.0.1:3000');
  return Array.from(list);
}

export function safeLog(level: 'INFO' | 'WARN' | 'ERROR', event: string, meta: Record<string, unknown> = {}): void {
  const redacted: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (/secret|password|key|token|authorization/i.test(k)) {
      redacted[k] = '[REDACTED]';
    } else {
      redacted[k] = v;
    }
  }
  const entry = { ts: new Date().toISOString(), level, event, ...redacted };
  if (level === 'ERROR') console.error(JSON.stringify(entry));
  else console.log(JSON.stringify(entry));
}
