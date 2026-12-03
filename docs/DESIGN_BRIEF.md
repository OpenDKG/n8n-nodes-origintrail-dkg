# Design Brief

## Problem

Research agents and human curators produce knowledge across chat, notebooks, feeds and notes. The evidence and the decisions usually end up in a chat log or a folder, disconnected from the data that supports them. DKG v10 gives that work a three-layer memory model, but most workflow tools lack a native, agent-friendly surface for it.

## Target user

- n8n builders running autoresearch or literature-review pipelines.
- Teams that want an AI Agent to stage findings privately, then share them only after a Curator approves.
- Developers who need provenance-tagged retrieval instead of a plain vector-store prompt loop.

## What this integration does

`n8n-nodes-origintrail-dkg` is one n8n community node with three agent-first operations:

1. **Stage Finding** writes a claim, source and structured metadata into Working Memory.
2. **Recall Memory** retrieves layer-tagged memory and returns compact provenance citations.
3. **Share to Team** performs the Curator-authority SHARE to Shared Working Memory after an explicit approval gate.

Low-level lifecycle operations remain available under an Advanced resource for operators and workflow authors.

## v10 faithfulness

- Working Memory is the default; no automatic sharing.
- SHARE is explicit and fails closed.
- The node never performs `vm/publish` in Round 1.
- The output envelope keeps `ual: null` and `round2PromotionReady: true`, so Verifiable Memory can be added later without changing consumers.
- Terminology follows v10: Context Graph, Knowledge Asset, Working Memory, Shared Working Memory, Curator, SHARE.

## LLM-Wiki / autoresearch fit

n8n is the orchestration layer where feeds, papers, repositories and chat turns become a research loop. The node is usable as an **n8n AI Agent tool**, so an agent can recall prior findings and stage new ones in the same conversation. A Curator approves the SHARE through a conversational approval step (Slack, Telegram or a Wait/Form fallback). That is the “retrieval, writing and verification collapse into one loop” shape the bounty asks for.

## Promotion path

A finding is staged in Working Memory, sealed, and shared to Shared Working Memory after approval. The provenance envelope preserves the Context Graph, KA name, layer, author, assertion URI and merkle root. Round 2 can add `vm/publish`, UAL population and oracle-facing verification without reshaping the stored data. Data uses schema.org and PROV-O so downstream context oracles can consume promoted artifacts.

## Conversational consensus

The node provides the executor and a fail-closed safety interlock. The approval workflow provides the consensus: a native Slack approval or a nonce-based text approval with an approver allowlist and expiry, bound to the exact KA and merkle root. A boolean alone is not presented as consensus.

## Adoption

The first users are n8n builders who already run research or content pipelines. The package ships two importable starters (`stage-finding` and `working-memory-to-shared-memory`) and documents the autoresearch curator and grounded recall agent blueprints. The node is discoverable in the n8n community panel and installable from the community registry.

## Out of scope

Verifiable Memory writes, on-chain/TRAC operations, TrueSeal, Dify, Mem0 and monorepo bundling. Round 1 is intentionally WM/SWM only.
