// Resolvers for the Jira issue panel and the Confluence content action (UI Kit).
import Resolver from '@forge/resolver';
import { handlers } from './runtime.js';

const resolver = new Resolver();

resolver.define('getPanelState', async ({ context }) => {
  const issueKey = context.extension?.issue?.key;
  return handlers.panelState({ issueKey, tenantId: context.cloudId });
});

resolver.define('evaluateFromPanel', async ({ payload, context }) => {
  const issueKey = context.extension?.issue?.key;
  return handlers.evaluate({ ...payload, issueKey }, context);
});

resolver.define('acquireLease', async ({ payload, context }) =>
  handlers.acquire({ environment: payload.environment, issueKey: context.extension?.issue?.key }, context));

resolver.define('releaseLease', async ({ payload, context }) =>
  handlers.release({ environment: payload.environment }, context));

resolver.define('stampConfluence', async ({ payload, context }) =>
  handlers.stampConfluence({
    contentId: context.extension?.content?.id,
    contentType: context.extension?.content?.type,
    issueKey: payload.issueKey
  }));

export const handler = resolver.getDefinitions();
