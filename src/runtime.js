// Forge runtime wiring shared by the action handlers and the UI resolvers.
import { kvs } from '@forge/kvs';
import { createHandlers } from './handlers.js';
import { jira, confluence } from './atlassian.js';

const store = {
  get: key => kvs.get(key).then(v => v ?? null),
  set: (key, value) => kvs.set(key, value),
  delete: key => kvs.delete(key)
};

export const handlers = createHandlers({
  store,
  secretProvider: () => process.env.RALPH_AUDIT_HMAC_SECRET,
  jira,
  confluence
});
