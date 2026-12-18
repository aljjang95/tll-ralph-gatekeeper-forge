import React, { useState } from 'react';
import ForgeReconciler, { Button, Label, SectionMessage, Stack, Text, Textfield } from '@forge/react';
import { invoke, view } from '@forge/bridge';

const App = () => {
  const [issueKey, setIssueKey] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const stamp = async () => {
    setBusy(true);
    try { setResult(await invoke('stampConfluence', { issueKey })); }
    catch (e) { setResult({ stamped: false, reason: String(e.message || e) }); }
    finally { setBusy(false); }
  };

  return (
    <Stack space="space.200">
      <Text>Adds the signed Ralph release receipt for a Jira issue to this page as a comment, after checking its signature.</Text>
      <Label labelFor="issueKey">Jira issue key</Label>
      <Textfield id="issueKey" placeholder="TLL-42" value={issueKey} onChange={e => setIssueKey(e.target.value)} />
      <Button appearance="primary" isDisabled={busy || !issueKey} onClick={stamp}>Verify and stamp</Button>
      {result && (
        <SectionMessage appearance={result.stamped ? 'success' : 'warning'}>
          <Text>{result.stamped ? `Stamped ${result.issueKey}: ${result.verdict} (${result.totalScore}/100)` : `Not stamped: ${result.reason}`}</Text>
        </SectionMessage>
      )}
      <Button onClick={() => view.close()}>Close</Button>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
