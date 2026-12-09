---
name: ralph-gatekeeper-atlassian-mcp
description: Connect third-party AI coding agents to the Ralph 92-Point Deterministic Release Gatekeeper & 20-Minute Multi-Tenant Lease Server via Atlassian MCP (rovo:mcp).
---
# Ralph Gatekeeper — Atlassian MCP Skill

1. Call `acquire-tenant-lease` (`tenantId`, `environment`, `holderId`, `issueKey`) before starting any production deployment.
2. Call `evaluate-release-gate` with measured CI assertions, CSP/secret scan status, canary readback status, Confluence rollback link flag, compliance flag, and P95 latency. Proceed only when `approved === true` (`totalScore >= 92`).
3. Verify tamper-evident receipts with `verify-audit-signature` and release the lease via `release-tenant-lease` after rollout.
