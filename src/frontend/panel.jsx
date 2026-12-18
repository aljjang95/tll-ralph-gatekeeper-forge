import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, Checkbox, Heading, Inline, Lozenge, SectionMessage,
  Spinner, Stack, Strong, Text, Textfield, Label
} from '@forge/react';
import { invoke } from '@forge/bridge';

const CHECKS = [
  ['cspAndSecretsClean', 'Security and secret scans clean'],
  ['canaryHttp200Verified', 'Canary returned HTTP 200'],
  ['rollbackPlanLinked', 'Rollback runbook linked in Confluence'],
  ['complianceClean', 'License and compliance checks clean']
];

function Verdict({ receipt, verification }) {
  if (!receipt) return <Text>No release check has run for this issue yet.</Text>;
  const approved = receipt.approved;
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={approved ? 'success' : 'removed'} isBold>
          {approved ? 'Approved for release' : 'Blocked'}
        </Lozenge>
        <Text><Strong>{receipt.totalScore}/100</Strong> (pass mark {receipt.passThreshold ?? 92})</Text>
        <Lozenge appearance={verification?.valid ? 'success' : 'moved'}>
          {verification?.valid ? 'Signature verified' : 'Signature not verified'}
        </Lozenge>
      </Inline>
      {Object.entries(receipt.breakdown).map(([k, v]) => <Text key={k}>{k}: {v}</Text>)}
      {receipt.blockers.length > 0 && (
        <SectionMessage appearance="error" title="Blockers">
          {receipt.blockers.map(b => <Text key={b}>{b}</Text>)}
        </SectionMessage>
      )}
      <Text>Signed {receipt.issuedAt}</Text>
    </Stack>
  );
}

const App = () => {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ testsPassed: '', testsTotal: '', p95LatencyMs: '' });
  const [checks, setChecks] = useState({});

  const load = () => invoke('getPanelState').then(setState).catch(e => setError(String(e.message || e)));
  useEffect(() => { load(); }, []);

  const run = async (fn, payload) => {
    setBusy(true); setError(null);
    try { await invoke(fn, payload); await load(); }
    catch (e) { setError(String(e.message || e)); }
    finally { setBusy(false); }
  };

  if (!state && !error) return <Spinner label="Loading release gate" />;

  const lease = state?.lease;
  const blockers = state?.liveBlockers;
  return (
    <Stack space="space.200">
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Heading as="h4">Latest verdict</Heading>
      <Verdict receipt={state?.receipt} verification={state?.verification} />

      <Heading as="h4">Live Jira blockers</Heading>
      <Text>
        {blockers == null ? 'Could not read blockers.'
          : blockers.count === 0 ? 'No open Highest-priority issues in this project.'
          : `${blockers.count} open Highest-priority issue(s): ${blockers.keys.join(', ')}`}
      </Text>

      <Heading as="h4">Production lease</Heading>
      <Text>{lease ? `Held until ${new Date(lease.expiresAtMs).toISOString()} (${lease.remainingSec}s left) for ${lease.issueKey}` : 'Free'}</Text>
      <ButtonGroup>
        <Button isDisabled={busy} onClick={() => run('acquireLease', { environment: 'production' })}>Take lease</Button>
        <Button isDisabled={busy} onClick={() => run('releaseLease', { environment: 'production' })}>Release my lease</Button>
      </ButtonGroup>

      <Heading as="h4">Run a gate check</Heading>
      <Box>
        {[['testsPassed', 'Passed assertions'], ['testsTotal', 'Total assertions'], ['p95LatencyMs', 'P95 latency (ms)']].map(([k, label]) => (
          <Stack key={k} space="space.050">
            <Label labelFor={k}>{label}</Label>
            <Textfield id={k} type="number" value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />
          </Stack>
        ))}
        {CHECKS.map(([k, label]) => (
          <Checkbox key={k} label={label} isChecked={!!checks[k]} onChange={e => setChecks({ ...checks, [k]: e.target.checked })} />
        ))}
      </Box>
      <Button appearance="primary" isDisabled={busy} onClick={() => run('evaluateFromPanel', {
        testsPassed: Number(form.testsPassed), testsTotal: Number(form.testsTotal), p95LatencyMs: Number(form.p95LatencyMs),
        ...Object.fromEntries(CHECKS.map(([k]) => [k, !!checks[k]]))
      })}>Evaluate and sign</Button>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
