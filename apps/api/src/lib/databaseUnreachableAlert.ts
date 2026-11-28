import type { SysadminAlertKind } from '@ficha/shared';
import { sysadminAlerts } from './sysadminAlerts';

// The API checks the database at startup and the deploy checks /health; after
// that, a broken connection (a rotated credential, Neon down, the pooler
// refusing) answers 503 to every request and nobody else is told
// (PLAN-observability.md, Phase 0b). errorHandler calls this on each such
// error; the operator gets at most one alert an hour per process.
export const DATABASE_ALERT_INTERVAL_MS = 60 * 60 * 1000;

interface Deps {
  raise: (kind: Extract<SysadminAlertKind, 'DATABASE_UNREACHABLE'>) => Promise<void>;
  now: () => number;
}

export function createDatabaseUnreachableAlert({ raise, now }: Deps): () => void {
  let lastRaisedAt: number | null = null;
  return () => {
    const at = now();
    if (lastRaisedAt !== null && at - lastRaisedAt < DATABASE_ALERT_INTERVAL_MS) return;
    lastRaisedAt = at;
    // raise never rejects, and sends the message even when it cannot record
    // the alert in the database that just failed.
    void raise('DATABASE_UNREACHABLE');
  };
}

export const alertDatabaseUnreachable = createDatabaseUnreachableAlert({
  raise: (kind) => sysadminAlerts.raise(kind),
  now: () => Date.now(),
});
