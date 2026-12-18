# TLL Ralph Gatekeeper Forge (`rovo:agent` + `rovo:mcp`)

[![Atlassian Forge](https://img.shields.io/badge/Atlassian_Forge-Rovo_Agent_%2B_MCP_Server-0052CC)](https://codegeist2026.devpost.com/)
[![Live Interactive Console](https://img.shields.io/badge/Live_Console-GitHub_Pages-2ea44f)](https://aljjang95.github.io/tll-ralph-gatekeeper-forge/)
[![License: MIT](https://img.shields.io/badge/License-MIT-141414)](./LICENSE)

**TLL Ralph Gatekeeper Forge** is a native **Atlassian Forge + Rovo Agent + Atlassian MCP Server** application built for **Atlassian Codegeist 2026** targeting **Apps for Software Teams (`$15,000`)**, **Best Rovo Agents (`$1,500`)**, and **Best Apps with Atlassian MCP Server (`$1,500`)**.

Modern software teams run multiple AI coding agents and human release engineers against shared Jira projects and production environments. Without a deterministic release gate and atomic deployment lease, teams suffer from concurrent deploy collisions, unlinked Confluence specifications, bypassed P0 blockers, and unsigned release approvals.

## Core Engineering Capabilities

1. **92-Point Deterministic Release Gate (`src/core/ralphGate.js`)**:
   - Evaluates release candidates against a strict `0–100` rubric (`score >= 92` required for production promotion).
   - Automatically blocks promotion when open P0/Blocker Jira issues exist, automated test pass rates drop below threshold, rollback runbooks are missing, or security scan findings remain unresolved.
2. **20-Minute Multi-Tenant Atomic Deployment Lease (`src/core/leaseManager.js`)**:
   - Prevents concurrent production deployment races across Rovo agents and CI pipelines using isolated tenant/environment lease locks with deterministic TTL expiration, safe renewal, and explicit release semantics.
3. **HMAC-SHA256 Tamper-Evident Audit Receipt Signer (`src/core/auditSigner.js`)**:
   - Generates canonical JSON audit payloads binding the Jira release key, commit SHA, gate score, lease holder, and UTC timestamp, signed with HMAC-SHA256 and verified in constant time (`crypto.timingSafeEqual`).
4. **Native Atlassian Rovo & External MCP Agent Interoperability (`manifest.yml` & `SKILL.md`)**:
   - Exposes Forge `rovo:agent` actions directly inside Jira/Confluence and ships an open `SKILL.md` workflow contract for external Model Context Protocol (MCP) coding agents.

## Architecture & Module Map

```
+-----------------------------------------------------------------------------+
| Jira Software Release / Epic  +  Confluence Rollback & Architecture Spec    |
+--------------------------------------+--------------------------------------+
                                       | Rovo Agent Action / MCP Tool Call
                                       v
+-----------------------------------------------------------------------------+
| Atlassian Forge Runtime (manifest.yml / src/index.js)                       |
|  1. ralphGate.js     -> Deterministic 92-Point Readiness & P0 Blocker Audit |
|  2. leaseManager.js  -> 20-Min Multi-Tenant Atomic Environment Lease Lock   |
|  3. auditSigner.js   -> Canonical JSON + Constant-Time HMAC-SHA256 Receipt  |
+-----------------------------------------------------------------------------+
```

| File | Responsibility |
| :--- | :--- |
| `manifest.yml` | Forge modules: `rovo:agent`, `rovo:mcp`, 4 actions, `jira:issuePanel`, `confluence:contentAction` |
| `src/index.js` | Rovo agent / MCP action entry points |
| `src/resolvers.js` | UI Kit resolvers for the Jira issue panel and Confluence content action |
| `src/handlers.js` | Handler logic with injected storage, Jira, Confluence and secret (tested) |
| `src/atlassian.js` | Jira (JQL blockers, issue properties, comments) and Confluence (footer comments) REST clients |
| `src/frontend/*.jsx` | UI Kit issue panel and Confluence stamp dialog |
| `src/core/ralphGate.js` | Pure deterministic 92-point release scoring rubric and blocker diagnostics |
| `src/core/leaseManager.js` | Multi-tenant atomic deployment lock acquisition, contention rejection, TTL expiry, and release |
| `src/core/auditSigner.js` | Canonical payload serialization, HMAC-SHA256 signing, and constant-time signature verification |
| `test/gatekeeper.test.mjs` | Automated Node.js test suite verifying rubric thresholds, lease contention, and tamper detection |
| `index.html` | Interactive browser simulation console hosted via GitHub Pages |

## Quickstart & tests

```bash
git clone https://github.com/aljjang95/tll-ralph-gatekeeper-forge.git
cd tll-ralph-gatekeeper-forge
npm test        # pure handler tests, no Atlassian account needed
```

## Deploy to the Codegeist development site

```bash
npm install
forge login                               # Atlassian email + API token
forge register                            # writes the real app ID into manifest.yml
forge variables set --encrypt RALPH_AUDIT_HMAC_SECRET <random 32+ chars>
forge variables set -e production --encrypt RALPH_AUDIT_HMAC_SECRET <random 32+ chars>
forge deploy
forge deploy -e production
forge site provision                      # free Rovo-enabled Codegeist site
forge install --demo-site
```

## Testing instructions for judges

1. Open the installation link and install the app on a Jira + Confluence site with Rovo enabled.
2. In Jira, create a project (any template) and an issue such as `REL-1 Release 2.4`. Open it: the **Ralph Release Gate** panel appears.
3. In the panel, enter 183 / 183 assertions and 312 ms P95, tick all four checks, and select **Evaluate and sign**. The verdict shows **Approved, 100/100, signature verified**, and a signed comment is added to the issue.
4. Create another issue in the same project with priority **Highest** and run the check again: the release is now **Blocked** by `P0_JIRA_VETO`.
5. Select **Take lease**, then ask a second user (or Rovo) to take it: the second attempt is refused until the first user releases it or 20 minutes pass.
6. Open **Rovo Chat**, choose the **Ralph Release Gatekeeper** agent and ask "Is REL-1 ready to ship?". Ralph asks for the CI facts, calls the gate and reports the verdict.
7. In Confluence, open any page, choose **More actions → Stamp Ralph release receipt**, enter `REL-1` and select **Verify and stamp**: a verified receipt comment is added to the page.
8. Optional, MCP: an admin enables the app's tools under Atlassian Administration → Connected apps; an MCP client then connects to `https://mcp.atlassian.com/forge/<app id>`.

## Security

- Lease holders come from the signed-in user's Atlassian account ID in the Forge context, never from LLM-extracted inputs.
- Receipts are signed with a secret stored as an encrypted Forge variable; the app refuses to sign without one.
- State lives in Forge Key-Value Store and Jira issue properties. The app makes no calls outside Atlassian.
- Signatures are compared in constant time (`crypto.timingSafeEqual`).
