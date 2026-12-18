import crypto from 'node:crypto';

export function canonicalize(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalize).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalize(value[k])).join(',') + '}';
}

export function signReleaseReceipt(gateEvaluation, signingSecret, issuedAtIso = new Date().toISOString()) {
  if (!signingSecret || signingSecret.length < 16) throw new Error('HMAC secret >= 16 chars required');
  const payload = {
    schema: 'tll.ralph.audit-receipt.v1',
    issuedAt: issuedAtIso,
    issueKey: gateEvaluation.issueKey,
    tenantId: gateEvaluation.tenantId,
    totalScore: gateEvaluation.totalScore,
    passThreshold: gateEvaluation.passThreshold,
    approved: gateEvaluation.approved,
    verdict: gateEvaluation.verdict,
    breakdown: gateEvaluation.breakdown,
    blockers: gateEvaluation.blockers,
    jiraBlockerCount: gateEvaluation.jiraBlockerCount ?? null
  };
  const signature = crypto.createHmac('sha256', signingSecret).update(canonicalize(payload), 'utf8').digest('hex');
  return { ...payload, algorithm: 'HMAC-SHA256', signature };
}

export function verifyReleaseReceipt(signedReceipt, signingSecret) {
  if (!signedReceipt || typeof signedReceipt !== 'object' || !signedReceipt.signature) {
    return { valid: false, reason: 'MISSING_SIGNATURE' };
  }
  const { signature, algorithm, ...payload } = signedReceipt;
  if (algorithm !== 'HMAC-SHA256') return { valid: false, reason: 'UNSUPPORTED_ALGORITHM' };
  const expectedHex = crypto.createHmac('sha256', signingSecret).update(canonicalize(payload), 'utf8').digest('hex');
  const sigBuf = Buffer.from(String(signature), 'hex');
  const expBuf = Buffer.from(expectedHex, 'hex');
  if (sigBuf.length !== expBuf.length) return { valid: false, reason: 'SIGNATURE_LENGTH_MISMATCH' };
  const match = crypto.timingSafeEqual(sigBuf, expBuf);
  return {
    valid: match,
    reason: match ? 'HMAC_SHA256_VERIFIED' : 'PAYLOAD_TAMPERED_OR_KEY_MISMATCH',
    issueKey: payload.issueKey,
    approved: payload.approved,
    totalScore: payload.totalScore
  };
}
