// Pure handler logic. Forge-specific clients (storage, Jira, Confluence, secret)
// are injected so the same code runs in Forge and in `npm test`.
import { evaluateDeterministicGate } from './core/ralphGate.js';
import { LeaseCoordinator } from './core/leaseManager.js';
import { signReleaseReceipt, verifyReleaseReceipt } from './core/auditSigner.js';

export const RECEIPT_PROPERTY = 'ralph-release-receipt';

const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

export function resolveIssueKey(payload = {}) {
  const raw = payload.issueKey || payload.context?.jira?.issueKey || payload.context?.extension?.issue?.key;
  if (!raw) return null;
  const key = String(raw).trim().toUpperCase();
  return ISSUE_KEY_RE.test(key) ? key : null;
}

export function resolveTenant(payload = {}, context = {}) {
  return String(payload.tenantId || context.cloudId || payload.context?.cloudId || 'default-tenant');
}

// The lease holder is the signed-in user from the Forge context, never an LLM-extracted input.
export function resolveHolder(context = {}) {
  return context.accountId || context.principal?.accountId || null;
}

function receiptStoreKey(issueKey) {
  return `ralph:receipt:${issueKey}`;
}

export function createHandlers({ store, secretProvider, jira = null, confluence = null, now = () => Date.now() }) {
  const leases = new LeaseCoordinator(store);

  function secret() {
    const value = secretProvider();
    if (!value || value.length < 32) {
      throw new Error('RALPH_AUDIT_HMAC_SECRET is not set. Run: forge variables set --encrypt RALPH_AUDIT_HMAC_SECRET <32+ chars>');
    }
    return value;
  }

  async function evaluate(payload = {}, context = {}) {
    const issueKey = resolveIssueKey(payload);
    const tenantId = resolveTenant(payload, context);
    let jiraBlockers = null;
    if (issueKey && jira) {
      jiraBlockers = await jira.openBlockers(issueKey);
    }
    const evaluation = evaluateDeterministicGate({ ...payload, issueKey: issueKey || 'UNLINKED', tenantId, jiraBlockers });
    const receipt = signReleaseReceipt(evaluation, secret(), new Date(now()).toISOString());
    if (issueKey) {
      await store.set(receiptStoreKey(issueKey), receipt);
      if (jira) {
        await jira.setIssueProperty(issueKey, RECEIPT_PROPERTY, receipt);
        await jira.addComment(issueKey, formatReceiptComment(receipt));
      }
    }
    return receipt;
  }

  async function acquire(payload = {}, context = {}) {
    const holderId = resolveHolder(context) || payload.holderId;
    if (!holderId) return { acquired: false, reason: 'NO_SIGNED_IN_USER' };
    return leases.acquire({
      tenantId: resolveTenant(payload, context),
      environment: String(payload.environment || 'production').toLowerCase(),
      holderId,
      issueKey: resolveIssueKey(payload) || 'UNSPECIFIED',
      nowMs: now()
    });
  }

  async function release(payload = {}, context = {}) {
    const holderId = resolveHolder(context) || payload.holderId;
    if (!holderId) return { released: false, reason: 'NO_SIGNED_IN_USER' };
    return leases.release({
      tenantId: resolveTenant(payload, context),
      environment: String(payload.environment || 'production').toLowerCase(),
      holderId,
      nowMs: now()
    });
  }

  async function storedReceipt(issueKey) {
    if (!issueKey) return null;
    return (await store.get(receiptStoreKey(issueKey))) || (jira ? await jira.getIssueProperty(issueKey, RECEIPT_PROPERTY) : null);
  }

  async function verify(payload = {}) {
    let receipt = null;
    if (payload.receiptJson) {
      try {
        receipt = typeof payload.receiptJson === 'string' ? JSON.parse(payload.receiptJson) : payload.receiptJson;
      } catch {
        return { valid: false, reason: 'RECEIPT_NOT_JSON' };
      }
    } else {
      receipt = await storedReceipt(resolveIssueKey(payload));
      if (!receipt) return { valid: false, reason: 'NO_RECEIPT_FOUND' };
    }
    return verifyReleaseReceipt(receipt, secret());
  }

  async function panelState({ issueKey, tenantId }) {
    const receipt = await storedReceipt(issueKey);
    const verification = receipt ? verifyReleaseReceipt(receipt, secret()) : null;
    const liveBlockers = jira && issueKey ? await jira.openBlockers(issueKey) : null;
    const lease = await leases.peek({ tenantId, environment: 'production', nowMs: now() });
    return { issueKey, receipt, verification, liveBlockers, lease };
  }

  async function stampConfluence({ contentId, contentType = 'page', issueKey }) {
    const key = resolveIssueKey({ issueKey });
    if (!key) return { stamped: false, reason: 'INVALID_ISSUE_KEY' };
    const receipt = await storedReceipt(key);
    if (!receipt) return { stamped: false, reason: 'NO_RECEIPT_FOUND' };
    const verification = verifyReleaseReceipt(receipt, secret());
    if (!verification.valid) return { stamped: false, reason: verification.reason };
    if (!confluence) return { stamped: false, reason: 'CONFLUENCE_UNAVAILABLE' };
    await confluence.addFooterComment(contentId, formatReceiptHtml(receipt), contentType);
    return { stamped: true, issueKey: key, verdict: receipt.verdict, totalScore: receipt.totalScore };
  }

  return { evaluate, acquire, release, verify, panelState, stampConfluence };
}

export function formatReceiptComment(receipt) {
  const lines = [
    `Ralph release gate: ${receipt.verdict} (${receipt.totalScore}/100, pass mark ${receipt.passThreshold ?? 92})`,
    ...Object.entries(receipt.breakdown).map(([k, v]) => `- ${k}: ${v}`),
    ...(receipt.blockers.length ? ['Blockers:', ...receipt.blockers.map(b => `- ${b}`)] : ['No blockers.']),
    `Signed ${receipt.algorithm} at ${receipt.issuedAt}: ${receipt.signature.slice(0, 16)}…`
  ];
  return lines.join('\n');
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function formatReceiptHtml(receipt) {
  const blockers = receipt.blockers.length
    ? `<ul>${receipt.blockers.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`
    : '<p>No blockers.</p>';
  return `<p><strong>Ralph release receipt for ${esc(receipt.issueKey)}</strong>: ${esc(receipt.verdict)} (${receipt.totalScore}/100)</p>`
    + blockers
    + `<p>Verified ${esc(receipt.algorithm)} signature <code>${esc(receipt.signature.slice(0, 16))}</code>, issued ${esc(receipt.issuedAt)}.</p>`;
}
