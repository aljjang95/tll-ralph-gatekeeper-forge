import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandlers } from '../src/index.js';

const SECRET = 'tll-ralph-codegeist-2026-hmac-secret-key';

test('92-point gate approves 100/100 release and verifies HMAC-SHA256 signature', async () => {
  const mem = new Map();
  const store = { async get(k){return mem.get(k)??null;}, async set(k,v){mem.set(k,v);}, async delete(k){mem.delete(k);} };
  const h = createHandlers(store, () => SECRET);
  const receipt = await h.evaluateGateHandler({
    issueKey: 'TLL-638', tenantId: 'tllhouse-prod', testsPassed: 183, testsTotal: 183,
    cspAndSecretsClean: true, canaryHttp200Verified: true, rollbackPlanLinked: true,
    complianceClean: true, p95LatencyMs: 312
  });
  assert.equal(receipt.totalScore, 100);
  assert.equal(receipt.approved, true);
  const check = await h.verifyReceiptHandler({ receiptJson: JSON.stringify(receipt) });
  assert.equal(check.valid, true);
});

test('92-point gate blocks sub-92 build and detects payload tampering', async () => {
  const mem = new Map();
  const store = { async get(k){return mem.get(k)??null;}, async set(k,v){mem.set(k,v);}, async delete(k){mem.delete(k);} };
  const h = createHandlers(store, () => SECRET);
  const blocked = await h.evaluateGateHandler({
    issueKey: 'TLL-639', tenantId: 'tllhouse-prod', testsPassed: 50, testsTotal: 50,
    cspAndSecretsClean: true, canaryHttp200Verified: true, rollbackPlanLinked: false,
    complianceClean: true, p95LatencyMs: 600
  });
  assert.equal(blocked.totalScore, 87);
  assert.equal(blocked.approved, false);
  const tampered = { ...blocked, totalScore: 99, approved: true };
  const verifyTampered = await h.verifyReceiptHandler({ receiptJson: JSON.stringify(tampered) });
  assert.equal(verifyTampered.valid, false);
});

test('20-minute multi-tenant lease prevents concurrent agent collision and permits expiry takeover', async () => {
  const mem = new Map();
  const store = { async get(k){return mem.get(k)??null;}, async set(k,v){mem.set(k,v);}, async delete(k){mem.delete(k);} };
  const h = createHandlers(store, () => SECRET);
  const t0 = 1765300000000;
  const a1 = await h.acquireLeaseHandler({ tenantId: 'moeumi', environment: 'prod', holderId: 'agent-a', issueKey: 'TLL-1', nowMs: t0 });
  assert.equal(a1.acquired, true);
  assert.equal(a1.activeLease.ttlSec, 1200);
  const a2 = await h.acquireLeaseHandler({ tenantId: 'moeumi', environment: 'prod', holderId: 'agent-b', issueKey: 'TLL-2', nowMs: t0 + 300000 });
  assert.equal(a2.acquired, false);
  const a3 = await h.acquireLeaseHandler({ tenantId: 'moeumi', environment: 'prod', holderId: 'agent-b', issueKey: 'TLL-2', nowMs: t0 + 1201000 });
  assert.equal(a3.acquired, true);
});
