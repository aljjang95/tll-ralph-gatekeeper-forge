import { evaluateDeterministicGate } from './core/ralphGate.js';
import { LeaseCoordinator } from './core/leaseManager.js';
import { signReleaseReceipt, verifyReleaseReceipt } from './core/auditSigner.js';

const memoryFallback = new Map();
const defaultStore = {
  async get(k) { return memoryFallback.get(k) ?? null; },
  async set(k, v) { memoryFallback.set(k, v); },
  async delete(k) { memoryFallback.delete(k); }
};

function getSigningSecret() {
  return process.env.RALPH_AUDIT_HMAC_SECRET || 'ralph-forge-default-dev-hmac-secret-2026';
}

export function createHandlers(store = defaultStore, secretProvider = getSigningSecret) {
  const leases = new LeaseCoordinator(store);
  return {
    async evaluateGateHandler(payload) {
      const evalResult = evaluateDeterministicGate(payload);
      const receipt = signReleaseReceipt(evalResult, secretProvider());
      await store.set(`ralph:last-receipt:${evalResult.issueKey}`, receipt);
      return receipt;
    },
    async acquireLeaseHandler(payload) { return leases.acquire(payload); },
    async releaseLeaseHandler(payload) { return leases.release(payload); },
    async verifyReceiptHandler({ receiptJson }) {
      const parsed = typeof receiptJson === 'string' ? JSON.parse(receiptJson) : receiptJson;
      return verifyReleaseReceipt(parsed, secretProvider());
    },
    async jiraPanelHandler(event) {
      const issueKey = event?.context?.extension?.issue?.key || 'UNKNOWN-0';
      const lastReceipt = await store.get(`ralph:last-receipt:${issueKey}`);
      return { issueKey, status: lastReceipt ? lastReceipt.verdict : 'PENDING_92PT_EVALUATION', lastReceipt };
    },
    async confluenceSignoffHandler(event) {
      const contentId = event?.context?.extension?.content?.id || 'CONF-0';
      return { contentId, stampedAt: new Date().toISOString(), gateThreshold: 92 };
    }
  };
}

const h = createHandlers();
export const evaluateGateHandler = h.evaluateGateHandler;
export const acquireLeaseHandler = h.acquireLeaseHandler;
export const releaseLeaseHandler = h.releaseLeaseHandler;
export const verifyReceiptHandler = h.verifyReceiptHandler;
export const jiraPanelHandler = h.jiraPanelHandler;
export const confluenceSignoffHandler = h.confluenceSignoffHandler;
