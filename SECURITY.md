# Security Notes

## Credentials

- The DKG bearer token is stored in n8n Credentials; the node never reads environment variables or the file system.
- Use an **agent-scoped** token. Do not use the node-admin token for workflow nodes, especially on a shared n8n instance.
- The credential test calls `GET /api/agent/identity`; it exposes the caller address, not the token.
- Never log the token or include it in node output/error messages.

## Curator authority

- `swm/share` is a Curator-authority operation. The node **fails closed** unless `confirmCuratorShare` is true.
- A boolean is only a safety interlock. The workflow must implement a real approval gate: approver allowlist, expiry, nonce or native Slack approval, and an exact `kaName` + `merkleRoot` binding.
- No automatic sharing from Stage Finding or any lifecycle write.
- No `vm/publish`, endorsement or verification operations in v0.1.0.

## Retrieval and SPARQL

- `Recall Memory` uses `POST /api/memory/search` when available; otherwise it uses a parameterized keyword query with escaped literals and a bounded limit.
- User/LLM input is escaped before being placed in a SPARQL string; the node never accepts arbitrary LLM-generated SPARQL.
- The optional Graph Query operation accepts a read-only SPARQL string from the workflow builder; treat it as trusted workflow configuration, not untrusted end-user input.
- Working Memory queries pass `agentAddress` so the node reads the correct per-agent view.

## Network

- The node talks only to the operator-configured DKG node (local or remote HTTPS). It does not contact any other host.
- Base URL validation accepts `http`/`https` only. Warn on remote plain HTTP. Do not follow redirects with the Bearer token attached.
- No third-party credentials are handled.

## Data and retention

- Working Memory is private to the agent.
- Shared Working Memory is gossip-replicated and TTL-bounded. Unsharing or deleting a local asset does not retract copies already gossiped to peers; surface this in the UI/docs.
- Do not stage secrets or personal data unless the Context Graph policy explicitly allows it. Add allow/ignore patterns in consuming workflows.
- The node enforces the API 10 MB request budget and warns before the 4 MiB SWM gossip cap; split large Knowledge Assets.

## Supply chain

- MIT license, zero runtime dependencies, no `preinstall`/`install`/`postinstall` scripts.
- Published from GitHub Actions with npm provenance.
- Run `npx @n8n/scan-community-package` on the published package before submitting for n8n verification.

## Reporting

Open a private security report via the repository's security advisory page, or contact the maintainer listed in `README.md`. Do not open a public issue for a credential leak or an unpatched vulnerability.
