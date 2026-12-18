// Rovo agent / Rovo MCP action handlers. Forge calls each with (payload, context).
import { handlers } from './runtime.js';

export const evaluateGateHandler = (payload, context) => handlers.evaluate(payload, context);
export const acquireLeaseHandler = (payload, context) => handlers.acquire(payload, context);
export const releaseLeaseHandler = (payload, context) => handlers.release(payload, context);
export const verifyReceiptHandler = payload => handlers.verify(payload);
