export const DEFAULT_LEASE_TTL_MS = 20 * 60 * 1000;

export class LeaseCoordinator {
  constructor(storeAdapter, ttlMs = DEFAULT_LEASE_TTL_MS) {
    this.store = storeAdapter;
    this.ttlMs = ttlMs;
  }

  _key(tenantId, environment) {
    return `ralph:lease:${tenantId}:${environment}`;
  }

  async acquire({ tenantId, environment = 'production', holderId, issueKey, nowMs = Date.now() }) {
    if (!tenantId || !holderId) throw new Error('tenantId and holderId are required');
    const key = this._key(tenantId, environment);
    const existing = await this.store.get(key);

    if (existing && existing.expiresAtMs > nowMs && existing.holderId !== holderId) {
      return {
        acquired: false,
        reason: 'LEASE_HELD_BY_ANOTHER_AGENT',
        activeLease: existing,
        remainingSec: Math.ceil((existing.expiresAtMs - nowMs) / 1000)
      };
    }

    const lease = {
      leaseId: `${tenantId}:${environment}:${nowMs.toString(36)}`,
      tenantId,
      environment,
      holderId,
      issueKey: issueKey || 'UNSPECIFIED',
      acquiredAtMs: existing && existing.holderId === holderId ? existing.acquiredAtMs : nowMs,
      renewedAtMs: nowMs,
      expiresAtMs: nowMs + this.ttlMs,
      ttlSec: Math.floor(this.ttlMs / 1000)
    };
    await this.store.set(key, lease);
    return { acquired: true, reason: existing ? 'LEASE_RENEWED_OR_EXPIRED_TAKEOVER' : 'LEASE_GRANTED', activeLease: lease };
  }

  async peek({ tenantId, environment = 'production', nowMs = Date.now() }) {
    const existing = await this.store.get(this._key(tenantId, environment));
    if (!existing || existing.expiresAtMs <= nowMs) return null;
    return { ...existing, remainingSec: Math.ceil((existing.expiresAtMs - nowMs) / 1000) };
  }

  async release({ tenantId, environment = 'production', holderId, nowMs = Date.now() }) {
    const key = this._key(tenantId, environment);
    const existing = await this.store.get(key);
    if (!existing || existing.expiresAtMs <= nowMs) {
      await this.store.delete(key);
      return { released: true, reason: 'NO_ACTIVE_LEASE' };
    }
    if (existing.holderId !== holderId) {
      return { released: false, reason: 'HOLDER_MISMATCH', activeHolder: existing.holderId };
    }
    await this.store.delete(key);
    return { released: true, reason: 'LEASE_RELEASED' };
  }
}
