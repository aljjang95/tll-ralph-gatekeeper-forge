import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandlers, RECEIPT_PROPERTY } from '../src/handlers.js';

const SECRET = 'test-only-hmac-secret-0123456789abcdef';
const ctxA = { accountId: 'acct-a', cloudId: 'cloud-1' };
const ctxB = { accountId: 'acct-b', cloudId: 'cloud-1' };
const GOOD = {
  issueKey: 'TLL-638', testsPassed: 183, testsTotal: 183, cspAndSecretsClean: true,
  canaryHttp200Verified: true, rollbackPlanLinked: true, complianceClean: true, p95LatencyMs: 312
};

function memStore() {
  const m = new Map();
  return { get: async k => m.get(k) ?? null, set: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); } };
}

function fakeJira(blockers = { count: 0, keys: [] }) {
  const calls = { props: {}, comments: [] };
  return {
    calls,
    openBlockers: async () => blockers,
    setIssueProperty: async (k, p, v) => { calls.props[`${k}/${p}`] = v; },
    getIssueProperty: async (k, p) => calls.props[`${k}/${p}`] ?? null,
    addComment: async (k, t) => { calls.comments.push([k, t]); }
  };
}

function make(opts = {}) {
  let t = opts.t0 ?? 1765300000000;
  const jira = opts.jira ?? fakeJira();
  const confluence = { comments: [], addFooterComment: async (id, html) => { confluence.comments.push([id, html]); } };
  const h = createHandlers({ store: memStore(), secretProvider: () => opts.secret ?? SECRET, jira, confluence, now: () => t });
  return { h, jira, confluence, advance: ms => { t += ms; } };
}

test('approves a 100/100 release, writes the receipt to Jira and verifies it', async () => {
  const { h, jira } = make();
  const r = await h.evaluate(GOOD, ctxA);
  assert.equal(r.totalScore, 100);
  assert.equal(r.approved, true);
  assert.deepEqual(jira.calls.props[`TLL-638/${RECEIPT_PROPERTY}`], r);
  assert.equal(jira.calls.comments.length, 1);
  assert.equal((await h.verify({ receiptJson: JSON.stringify(r) })).valid, true);
  assert.equal((await h.verify({ issueKey: 'TLL-638' })).valid, true);
});

test('open Highest-priority Jira issues veto an otherwise perfect release', async () => {
  const { h } = make({ jira: fakeJira({ count: 2, keys: ['TLL-1', 'TLL-2'] }) });
  const r = await h.evaluate(GOOD, ctxA);
  assert.equal(r.totalScore, 100);
  assert.equal(r.approved, false);
  assert.match(r.blockers.join(' '), /P0_JIRA_VETO: 2 open/);
});

test('a failed Jira read fails closed', async () => {
  const { h } = make({ jira: fakeJira({ count: null, keys: [], error: true }) });
  const r = await h.evaluate(GOOD, ctxA);
  assert.equal(r.approved, false);
  assert.match(r.blockers.join(' '), /P0_JIRA_UNVERIFIED/);
});

test('blocks a sub-92 build and detects tampering', async () => {
  const { h } = make();
  const r = await h.evaluate({ ...GOOD, issueKey: 'TLL-639', rollbackPlanLinked: false, p95LatencyMs: 600 }, ctxA);
  assert.equal(r.totalScore, 87);
  assert.equal(r.approved, false);
  const v = await h.verify({ receiptJson: JSON.stringify({ ...r, totalScore: 99, approved: true }) });
  assert.equal(v.valid, false);
});

test('lease holder comes from the signed-in user, blocks others, and expires after 20 minutes', async () => {
  const { h, advance } = make();
  const a = await h.acquire({ environment: 'production', issueKey: 'TLL-1', holderId: 'spoofed' }, ctxA);
  assert.equal(a.acquired, true);
  assert.equal(a.activeLease.holderId, 'acct-a');
  assert.equal(a.activeLease.ttlSec, 1200);
  advance(5 * 60 * 1000);
  assert.equal((await h.acquire({ environment: 'production' }, ctxB)).acquired, false);
  assert.equal((await h.release({ environment: 'production' }, ctxB)).released, false);
  advance(16 * 60 * 1000);
  assert.equal((await h.acquire({ environment: 'production' }, ctxB)).acquired, true);
});

test('refuses to sign without a strong secret', async () => {
  const { h } = make({ secret: '' });
  await assert.rejects(() => h.evaluate(GOOD, ctxA), /RALPH_AUDIT_HMAC_SECRET/);
});

test('stamps Confluence only with a verified receipt', async () => {
  const { h, confluence } = make();
  assert.equal((await h.stampConfluence({ contentId: '99', issueKey: 'TLL-638' })).reason, 'NO_RECEIPT_FOUND');
  await h.evaluate(GOOD, ctxA);
  const s = await h.stampConfluence({ contentId: '99', issueKey: 'tll-638' });
  assert.equal(s.stamped, true);
  assert.match(confluence.comments[0][1], /APPROVED_FOR_RELEASE/);
});

test('panel state shows receipt, verification, live blockers and lease', async () => {
  const { h } = make();
  await h.evaluate(GOOD, ctxA);
  await h.acquire({ environment: 'production', issueKey: 'TLL-638' }, ctxA);
  const s = await h.panelState({ issueKey: 'TLL-638', tenantId: 'cloud-1' });
  assert.equal(s.verification.valid, true);
  assert.equal(s.liveBlockers.count, 0);
  assert.equal(s.lease.holderId, 'acct-a');
});
