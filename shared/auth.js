// One sign-in for the whole app. The username and password come from the environment, never from the code.
import crypto from 'node:crypto';

const digest = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

/** Counts sign-in attempts in memory. update() must read and write in one step. */
export const memoryAttempts = () => { const m = new Map(); return { update: (key, fn) => { const v = fn(m.get(key) || { n: 0, until: 0 }); m.set(key, v); }, clear: key => { m.delete(key); } }; };

export function createAuth({ user, password, secret = crypto.randomBytes(32).toString('hex'), hours = 12, maxTries = 5, lockMinutes = 15, attempts = memoryAttempts(), now = () => Date.now() }) {
  if (!user || !password) throw new Error('ADMIN_USER and ADMIN_PASSWORD must be set');
  // The password is part of the key, so changing it signs everyone out
  const key = digest(`${secret}\n${user}\n${password}`), maxAge = hours * 3600;
  const sign = text => crypto.createHmac('sha256', key).update(text).digest('hex');
  return {
    maxAge, sign, matches: (text, sig) => same(sig ?? '', sign(text)),
    // Both comparisons always run, so timing does not reveal which part was wrong
    check(u, p) { const a = same(u, user), b = same(p, password); return a && b; },
    issue() { const exp = now() + maxAge * 1000; return `${exp}.${sign('session:' + exp)}`; },
    verify(token) {
      if (typeof token !== 'string') return false;
      const [e, sig = ''] = token.split('.'), exp = Number(e);
      if (!Number.isFinite(exp) || exp <= now()) return false;
      return same(sig, sign('session:' + e));
    },
    /** Counts a try before the password is checked, so many tries at once cannot slip past. False when locked. */
    async attempt(client) {
      let ok = true;
      await attempts.update(client, f => {
        if (f.until > now()) { ok = false; return f; }
        const n = (f.at > now() - lockMinutes * 60000 ? f.n : 0) + 1; ok = true;
        return n >= maxTries ? { n: 0, at: now(), until: now() + lockMinutes * 60000 } : { n, at: now(), until: 0 };
      });
      return ok;
    },
    clear: client => attempts.clear(client),
  };
}
