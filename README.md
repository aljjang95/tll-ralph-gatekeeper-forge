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
| `manifest.yml` | Atlassian Forge module declarations (`rovo:agent`, actions, least-privilege Jira/Confluence storage scopes) |
| `src/index.js` | Forge action handlers wiring Rovo agent inputs to the gatekeeper, lease manager, and audit signer |
| `src/core/ralphGate.js` | Pure deterministic 92-point release scoring rubric and blocker diagnostics |
| `src/core/leaseManager.js` | Multi-tenant atomic deployment lock acquisition, contention rejection, TTL expiry, and release |
| `src/core/auditSigner.js` | Canonical payload serialization, HMAC-SHA256 signing, and constant-time signature verification |
| `test/gatekeeper.test.mjs` | Automated Node.js test suite verifying rubric thresholds, lease contention, and tamper detection |
| `index.html` | Interactive browser simulation console hosted via GitHub Pages |

## Quickstart & Automated Test Suite

```bash
git clone https://github.com/aljjang95/tll-ralph-gatekeeper-forge.git
cd tll-ralph-gatekeeper-forge
npm test
```

## Deploying to Atlassian Cloud

```bash
npm install -g @forge/cli
forge login
forge deploy --environment production
forge install --product jira
```

## Security & Runs-on-Atlassian Guarantees

- **Zero Third-Party Egress**: All release scoring, lease state transitions, and cryptographic receipt verification execute inside Atlassian Forge compute and Forge Storage.
- **Constant-Time Signature Verification**: Prevents timing side-channels when validating release receipts across CI pipelines.
