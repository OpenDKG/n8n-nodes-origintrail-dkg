# Example Workflows

`stage-finding.json` is an importable starter: Manual Trigger → research item → **Stage Finding**. Replace the Context Graph placeholder and select the credential.

`working-memory-to-shared-memory.json` is the importable demo workflow: **Stage Finding (WM)** → **Share to Team (SWM)** → **Recall from SWM**. It needs a real Context Graph ID and the `originTrailDkgApi` credential; the Share step is explicit and fails closed.

The two advanced workflows below are documented blueprints. Export them from a working n8n instance after the node is installed; do not hand-fake the JSON.

## 1. `autoresearch-llm-wiki-curator.json`

Goal: an AI Agent ingests a research item, stages a finding in Working Memory, and a Curator approves SHARE through a conversational approval step.

Suggested node graph:

1. **Manual Trigger / RSS / arXiv** — input item.
2. **AI Agent** with two `OriginTrail DKG` tool instances:
   - **Recall Memory**: `query = {{ $fromAI('query', 'Topic or entity to check for prior findings', 'string') }}`
   - **Stage Finding**: `kaName`, `topic`, `summary`, `sourceUrl` bound with `$fromAI(...)`, `sealAfterWrite: true`
3. **Slack — Send and Wait for Response** (or a Wait/Form fallback) with:
   - `Response Type: Approval` for native Slack approval, or `Free Text` with `APPROVE <nonce>`
   - `Restrict Who Can Approve` = Curator allowlist
   - `Limit Wait Time` = 15–60 minutes
4. **IF / Code** — verify the responder, expiry, and the exact `kaName` + `merkleRoot` binding.
5. **OriginTrail DKG — Share to Team** on the approved branch, with `confirmCuratorShare: true` and the audit nonce/approver.
6. **Reject / timeout branch** — leave the asset private in WM, or discard it.

Local demo note: native Slack inline approval needs public HTTPS. Use the link-based approval, a Wait/Form node, or a tunnel.

## 2. `grounded-agent-recall.json`

Goal: a chat agent answers strictly from WM ∪ SWM with inline provenance citations.

Suggested node graph:

1. **Chat Trigger**
2. **AI Agent** with one `OriginTrail DKG` tool instance:
   - **Recall Memory**: `query = {{ $fromAI('query', 'What the user wants to recall', 'string') }}`, `memoryScope: wm_swm`
3. The agent cites `kaName`, `memoryLayer`, `merkleRoot` and `author` from the tool output.

Telegram note: Telegram does not have the same native Send-and-Wait approval as Slack. Use a Telegram trigger plus a Wait/webhook correlation or an inline keyboard; do not claim parity.

## Export checklist

- [ ] Install the node in a dev n8n instance.
- [ ] Configure the `originTrailDkgApi` credential.
- [ ] Run both workflows against a dev DKG node.
- [ ] Export the workflow JSON into this folder.
- [ ] Remove real tokens, node IDs and Context Graph secrets before committing.
