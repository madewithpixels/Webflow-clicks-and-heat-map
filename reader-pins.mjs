import { Buffer } from 'node:buffer';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const MAX_ATTEMPTS = 5;
const DEVICE_MS = 90 * 24 * 60 * 60 * 1000;
const SESSION_MS = 60 * 60 * 1000;
const deviceHash = device => createHash('sha256').update(device).digest('hex');

export function validDevice(value) {
  return typeof value === 'string' && value.length === 64 && /^[a-f0-9]{64}$/.test(value);
}

function matches(left, right) {
  return validDevice(left) && validDevice(right) &&
    timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

export function createReaderPins(db, secret) {
  const sign = (...values) => createHmac('sha256', secret).update(JSON.stringify(values)).digest('hex');

  return {
    async pair(site, origin, pin, previous, now) {
      const device = randomBytes(32).toString('hex');
      const hash = deviceHash(device);
      const statements = [db.prepare(`
        INSERT INTO reader_devices (device_hash, site, origin, pin_tag, expires_at)
        VALUES (?, ?, ?, ?, ?)
      `).bind(hash, site, origin, sign('pin', hash, pin), now + DEVICE_MS)];
      if (validDevice(previous)) {
        statements.push(db.prepare(`
          DELETE FROM reader_devices WHERE device_hash = ? AND site = ? AND origin = ?
        `).bind(deviceHash(previous), site, origin));
      }
      await db.batch(statements);
      return device;
    },

    async unlock(site, origin, device, pin, now) {
      const hash = deviceHash(device);
      // Reserve an attempt before checking the PIN so parallel requests share the same limit.
      const attempt = await db.prepare(`
        UPDATE reader_devices SET attempts = attempts + 1
        WHERE device_hash = ? AND site = ? AND origin = ? AND expires_at > ? AND attempts < ?
        RETURNING attempts, pin_tag
      `).bind(hash, site, origin, now, MAX_ATTEMPTS).first();
      if (!attempt) return { locked: true };
      if (!matches(attempt.pin_tag, sign('pin', hash, pin))) return { locked: attempt.attempts >= MAX_ATTEMPTS };

      const paired = await db.prepare(`
        UPDATE reader_devices SET attempts = 0
        WHERE device_hash = ? AND expires_at > ? RETURNING device_hash
      `).bind(hash, now).first();
      if (!paired) return { locked: true };
      const expires = String(now + SESSION_MS);
      return { token: ['pin', hash, expires, sign('session', site, origin, hash, expires)].join('.') };
    },

    async accepts(auth, site, origin, now) {
      const session = /^Bearer pin\.([a-f0-9]{64})\.(\d{13})\.([a-f0-9]{64})$/.exec(auth);
      if (!session) return false;
      const [, hash, expires, signature] = session;
      if (Number(expires) <= now || !matches(signature, sign('session', site, origin, hash, expires))) return false;
      return Boolean(await db.prepare(`
        SELECT device_hash FROM reader_devices WHERE device_hash = ? AND site = ? AND origin = ? AND expires_at > ?
      `).bind(hash, site, origin, now).first());
    }
  };
}
