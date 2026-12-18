export const PASS_THRESHOLD = 92;

export function evaluateDeterministicGate(input = {}) {
  const {
    issueKey = 'UNKNOWN-0',
    tenantId = 'default-tenant',
    testsPassed = 0,
    testsTotal = 0,
    cspAndSecretsClean = false,
    canaryHttp200Verified = false,
    rollbackPlanLinked = false,
    complianceClean = false,
    p95LatencyMs = 9999,
    latencyBudgetMs = 500,
    jiraBlockers = null
  } = input;

  const breakdown = {};
  const blockers = [];

  if (testsTotal > 0 && testsPassed >= testsTotal) {
    breakdown.testAssertions = 25;
  } else if (testsTotal > 0) {
    breakdown.testAssertions = Math.floor(Math.max(0, Math.min(1, testsPassed / testsTotal)) * 20);
    blockers.push(`Failing assertions: ${testsPassed}/${testsTotal}`);
  } else {
    breakdown.testAssertions = 0;
    blockers.push('Zero automated test assertions executed');
  }

  if (cspAndSecretsClean === true) {
    breakdown.securityAndCsp = 25;
  } else {
    breakdown.securityAndCsp = 0;
    blockers.push('P0_SECURITY_VETO: CSP or secret hygiene check failed');
  }

  let opsScore = 0;
  if (canaryHttp200Verified === true) opsScore += 12;
  else blockers.push('Canary readback unverified');
  if (rollbackPlanLinked === true) opsScore += 8;
  else blockers.push('Confluence rollback runbook missing');
  breakdown.canaryAndRollback = opsScore;

  if (complianceClean === true) breakdown.compliance = 15;
  else {
    breakdown.compliance = 0;
    blockers.push('Regulatory or license compliance violation');
  }

  if (p95LatencyMs <= latencyBudgetMs) breakdown.performanceBudget = 15;
  else if (p95LatencyMs <= latencyBudgetMs * 1.4) breakdown.performanceBudget = 10;
  else if (p95LatencyMs <= latencyBudgetMs * 2) breakdown.performanceBudget = 5;
  else {
    breakdown.performanceBudget = 0;
    blockers.push(`P95 latency ${p95LatencyMs}ms exceeds 2x budget`);
  }

  // Live Jira signal: open Highest/Blocker issues in the same project veto the release.
  if (jiraBlockers && jiraBlockers.error) {
    blockers.push('P0_JIRA_UNVERIFIED: could not read open blockers from Jira');
  } else if (jiraBlockers && jiraBlockers.count > 0) {
    const sample = (jiraBlockers.keys || []).slice(0, 5).join(', ');
    blockers.push(`P0_JIRA_VETO: ${jiraBlockers.count} open Highest/Blocker issue(s)${sample ? ` (${sample})` : ''}`);
  }

  const totalScore = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const hasP0Veto = blockers.some(b => b.startsWith('P0_'));
  const approved = totalScore >= PASS_THRESHOLD && !hasP0Veto && testsTotal > 0 && testsPassed === testsTotal;

  return {
    issueKey,
    tenantId,
    totalScore,
    passThreshold: PASS_THRESHOLD,
    approved,
    verdict: approved ? 'APPROVED_FOR_RELEASE' : 'BLOCKED_BELOW_RALPH_92_GATE',
    breakdown,
    blockers,
    jiraBlockerCount: jiraBlockers ? jiraBlockers.count : null
  };
}
