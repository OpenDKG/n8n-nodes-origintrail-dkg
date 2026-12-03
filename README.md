# n8n-nodes-origintrail-dkg

An **n8n community node** for **OriginTrail DKG v10 Working Memory and Shared Working Memory**.

It gives n8n workflows and n8n AI Agents an agent-first memory surface:

- **Stage Finding** — write a research finding into Working Memory, with schema.org and PROV-O provenance.
- **Recall Memory** — retrieve layer-tagged memory with citations and trust weights.
- **Share to Team** — share a finalized Knowledge Asset to Shared Working Memory only after an explicit Curator approval.

Low-level lifecycle operations (create, write, finalize, share, pull, discard, inspect, job status) live under an **Advanced** resource.

> **Status:** v0.1.2 is the current release (`n8n-nodes-origintrail-dkg@0.1.2`) with provenance. This node does **not** publish to Verifiable Memory, does **not** use TrueSeal, and does **not** support Dify or Mem0.

## Requirements

- **Node.js 24+** for building and developing the node.
- A running **DKG v10 node** (dev/testnet for integration tests; never run destructive tests against mainnet).
- n8n for local development. The exact n8n version is the one `n8n-node dev` pulls in Step 1; record it in `docs/COMPATIBILITY.md`. On n8n 3.0, `n8n-node dev` uses Docker or Podman; `--external-n8n` is the fallback.

## Install

### n8n self-hosted (community node)

1. Open **Settings → Community Nodes**.
2. Install `n8n-nodes-origintrail-dkg`.
3. Add an **OriginTrail DKG API** credential.

For n8n 2.x npm installations, you can alternatively run:

```bash
cd ~/.n8n/nodes
npm install n8n-nodes-origintrail-dkg
```

n8n Cloud requires a verified community node. This project is not verified yet; use a self-hosted n8n instance for now.

## Credentials

| Field | Description |
|---|---|
| Base URL | DKG node URL. Default `http://127.0.0.1:9200`; a local install may use another port such as `9320`. |
| API Token | Bearer token. Use an **agent-scoped** token, not the node-admin token. |
| Default Context Graph ID | Optional fallback for the node parameter. |

The credential test calls `GET /api/agent/identity` and verifies the caller.

## First step: pull the live contract

Before coding or testing against a node, pull its installed contract:

```bash
DKG_TEST_NODE_URL=http://127.0.0.1:9320 npm run discover
```

This writes `docs/dkg-skill.md` and `docs/dkg-skill.meta.json` (both gitignored because they are environment-specific). Use the routes and versions in that file as the source of truth for your node build.

## Development

```bash
npm install
npm run discover
npm run build
npm test
npm run lint
npm run dev
```

`npm run dev` starts n8n with the node loaded. On n8n 3.0 it needs Docker or Podman; use `--external-n8n` if you run n8n yourself.

`npm run test:integration` is skipped by default. On a disposable dev/testnet node, run `npm run test:setup` first with `DKG_ADMIN_TOKEN`; it registers a custodial agent, creates a curated Context Graph, and writes a local `.env.local` (gitignored). See `test/integration/README.md`. Never point it at mainnet.

## Operations

### Agent Memory (default)

| Operation | What it does |
|---|---|
| **Stage Finding** | Inspects the existing KA state, creates or pulls a draft, writes quads, optionally finalizes. Defaults to `sealAfterWrite: true`. Never shares automatically. |
| **Recall Memory** | Uses `POST /api/memory/search` when the node exposes it; otherwise falls back to a lexical SPARQL query. Labels the result `dkg-memory-search` or `sparql-lexical-fallback`. |
| **Share to Team** | Calls `POST /api/knowledge-assets/{name}/swm/share` only when **Confirm Curator Share** is true. Verifies `swmShared: true`; handles pending catalog handoff, existing jobs and recovery. |

### Knowledge Asset Lifecycle (Advanced)

Create Draft, Write Quads, Finalize / Seal, Share Draft, Pull From SWM, Discard Draft, Inspect Asset, Check Job Status.

### Graph Query (Advanced)

Execute a read-only SPARQL query against `working-memory` or `shared-working-memory` with an optional `includeSharedMemory` merge.

## Using it as an n8n AI Agent tool

`usableAsTool: true` is set on the node. In an AI Agent workflow:

1. Add **one** `OriginTrail DKG` node instance and set it to **Stage Finding**.
2. Add a second instance and set it to **Recall Memory**.
3. Add a third instance and set it to **Share to Team** when the workflow has an approval gate.
4. Bind model-fillable text fields with `{{ $fromAI(...) }}`; keep Resource/Operation dropdowns builder-configured.

The tool description is generated from each operation's `action` text. Keep the actions clear and specific.

> **Legacy note:** `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true` was needed on n8n <1.85. It was removed in 1.85.0; current n8n uses `usableAsTool: true` directly. Do not require the env flag on current versions.

## Conversational Curator approval

A boolean in the node is only a safety interlock. The real approval lives in the workflow:

- **Slack:** use `Message → Send and Wait for Response`, `Response Type: Approval`, `Restrict Who Can Approve`, and `Limit Wait Time`. The output includes `approved` and the responder.
- **Local demo fallback:** use a Wait/Form node or a link-based approval; native Slack inline approval needs public HTTPS.
- **Telegram:** there is no native Slack-equivalent Send-and-Wait approval; use a trigger plus a Wait/webhook correlation or an inline keyboard.
- Bind the approval to the exact `kaName` + `merkleRoot`; expire it; make it idempotent.
- `Stage Finding` must finalize before approval so a merkle root exists.

## Share contract

A share succeeds only when the response has `swmShared: true` **and** no nested errors. HTTP 200 alone is not success.

- A pending `catalogHandoff` is a successful SWM commit; surface `handoffPending: true` and the recovery job.
- `409` with `existingJobId`: poll the existing job; do not resend.
- `503` with `recoveryState`, `recoveryJobId` or `recoveryStatusUrl`: poll; do not replay.
- `PROMOTE_RETRYABLE_FAILURE`: wait for the prerequisite, retry the same asset with the same Context Graph and name; never create a replacement.
- `PROMOTE_POST_COMMIT_FAILURE`: do not replay; observe the recovery job.
- `KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE` (422): configure the author signer and retry the same sealed asset.

Advanced recovery fields are 10.1.x-era; handle unknown codes generically on 10.0.x.

## Scope guardrail

- In scope: WM and SWM only.
- Out of scope: `vm/publish`, `verifiable-memory` views, on-chain/TRAC operations, TrueSeal, Dify, Mem0.
- No automatic sharing. `swm/share` is a Curator-authority operation and fails closed unless explicitly confirmed.

## Demo

[Watch the narrated 1080p walkthrough (1m 48s)](docs/demo.mp4): explains the three-layer DKG v10 architecture, fail-closed Curator SHARE gate, live n8n workflow execution (Working Memory → Shared Working Memory → Recall), provenance JSON output, and package security verification.

![OriginTrail DKG workflow in n8n](docs/demo-workflow.png)

![Recall output with provenance](docs/demo-recall-json.png)

The final Recall output shows `swmShared: true`, `trustWeight: 1.15`, and one SPARQL binding containing the finding text.

## Publishing

The one-time npm bootstrap and the planned migration to Trusted Publishing (OIDC) are recorded in [`docs/PUBLISHING.md`](docs/PUBLISHING.md). The bypass-2FA token is temporary and must be deleted after the first publish.

## Registry submission

The pre-filled entry is in `registry/n8n-nodes-origintrail-dkg.json`. Copy it to `integrations/` in a fork of `OriginTrail/dkg-integrations`, replace the placeholders, and validate locally. See `docs/REGISTRY.md`.

## Maintenance

Maintainer: **@a-51-50**. Minimum support window: **6 months post-merge**. Security reports: see `SECURITY.md`.

## License

MIT
