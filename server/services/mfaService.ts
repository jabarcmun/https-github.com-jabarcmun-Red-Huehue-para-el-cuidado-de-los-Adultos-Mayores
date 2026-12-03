import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Stateless HMAC signing secret for horizontal scaling across microservice pods
const MFA_SIGNING_KEY =
  process.env.MFA_SIGNING_SECRET && process.env.MFA_SIGNING_SECRET.length >= 16
    ? process.env.MFA_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(secret: string): Buffer {
  const cleaned = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function computeTotpCode(secret: string, stepOffset = 0, periodSec = 30): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(Date.now() / 1000 / periodSec) + stepOffset;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string): boolean {
  const normalized = code.trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = computeTotpCode(secret, offset);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(accountEmail: string, secret: string): string {
  const issuer = encodeURIComponent('Red Huehuetéotl');
  const label = encodeURIComponent(`Red Huehuetéotl:${accountEmail}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export interface SignedOtpChallenge {
  challengeToken: string;
  expiresAt: number;
  previewHint: string;
}

export function issueOtpChallenge(uid: string, secret: string): SignedOtpChallenge {
  const code = computeTotpCode(secret, 0);
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const payload = `${uid}:${code}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', MFA_SIGNING_KEY).update(payload).digest('hex');
  const challengeToken = Buffer.from(JSON.stringify({ uid, expiresAt, sig })).toString('base64url');
  return {
    challengeToken,
    expiresAt,
    previewHint: code,
  };
}

export function verifyOtpChallenge(
  uid: string,
  secret: string | undefined,
  code: string,
  challengeToken?: string
): boolean {
  const normalized = code.trim();
  if (!/^\d{6}$/.test(normalized)) return false;

  if (secret && verifyTotpCode(secret, normalized)) {
    return true;
  }

  if (challengeToken) {
    try {
      const parsed = JSON.parse(Buffer.from(challengeToken, 'base64url').toString('utf8')) as {
        uid?: string;
        expiresAt?: number;
        sig?: string;
      };
      if (parsed.uid !== uid || !parsed.expiresAt || Date.now() > parsed.expiresAt || !parsed.sig) {
        return false;
      }
      const expectedPayload = `${uid}:${normalized}:${parsed.expiresAt}`;
      const expectedSig = crypto
        .createHmac('sha256', MFA_SIGNING_KEY)
        .update(expectedPayload)
        .digest('hex');
      if (
        expectedSig.length === parsed.sig.length &&
        crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(parsed.sig))
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}
