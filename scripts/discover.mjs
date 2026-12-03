#!/usr/bin/env node
/**
 * Pull the installed DKG node's operational contract before coding.
 *
 * Usage:
 *   DKG_TEST_NODE_URL=http://127.0.0.1:9320 npm run discover
 *   npm run discover -- http://127.0.0.1:9320
 *
 * The full skill is written to docs/dkg-skill.md and is gitignored because it is
 * environment-specific. docs/dkg-skill.meta.json is also gitignored; commit a
 * sanitized contract summary instead.
 */
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const baseUrl = (
	process.env.DKG_TEST_NODE_URL ??
	process.argv[2] ??
	'http://127.0.0.1:9200'
).replace(/\/+$/, '');
const token = process.env.DKG_AUTH_TOKEN?.trim();

function lineValue(text, prefix) {
	const line = text
		.split(/\r?\n/)
		.find((candidate) => candidate.trim().startsWith(prefix));
	return line ? line.trim().slice(prefix.length).trim() : null;
}

async function get(pathname, headers = {}) {
	const response = await fetch(`${baseUrl}${pathname}`, {
		headers,
		signal: AbortSignal.timeout(20_000),
	});
	if (!response.ok) {
		throw new Error(`${pathname} returned HTTP ${response.status}`);
	}
	return response;
}

async function main() {
	const skillResponse = await get('/.well-known/skill.md');
	const skill = await skillResponse.text();
	const sha256 = createHash('sha256').update(skill).digest('hex');

	await writeFile(path.join(root, 'docs', 'dkg-skill.md'), skill, 'utf8');

	const meta = {
		fetchedAt: new Date().toISOString(),
		baseUrl,
		bytes: Buffer.byteLength(skill, 'utf8'),
		sha256,
		nodeVersion: lineValue(skill, '- **Node version:**'),
		skillBaseUrl: lineValue(skill, '- **Base URL:**'),
		hasMemorySearchRoute: skill.includes('/api/memory/search'),
		hasShareRecoveryDocs:
			skill.includes('catalogHandoff') ||
			skill.includes('PROMOTE_POST_COMMIT_FAILURE') ||
			skill.includes('KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE'),
		hasFinalizeGuarded: skill.includes('finalize-guarded'),
	};

	if (token) {
		const identityResponse = await get('/api/agent/identity', {
			Authorization: `Bearer ${token}`,
		});
		const identity = await identityResponse.json();
		meta.identity = {
			agentAddress: identity.agentAddress ?? null,
			peerId: identity.peerId ?? null,
		};

		const statusResponse = await get('/api/status', {
			Authorization: `Bearer ${token}`,
		});
		const status = await statusResponse.json();
		meta.node = {
			name: status.name ?? null,
			version: status.version ?? null,
			nodeRole: status.nodeRole ?? null,
			networkName: status.networkName ?? null,
			asyncPublisherAvailable: status.asyncPublisher?.available ?? null,
		};
	}

	await writeFile(
		path.join(root, 'docs', 'dkg-skill.meta.json'),
		`${JSON.stringify(meta, null, 2)}\n`,
		'utf8',
	);

	console.log(`DKG contract fetched from ${baseUrl}`);
	console.log(`  node: ${meta.nodeVersion ?? 'unknown'}`);
	console.log(`  skill base URL: ${meta.skillBaseUrl ?? 'unknown'}`);
	console.log(`  bytes: ${meta.bytes}  sha256: ${sha256.slice(0, 16)}...`);
	console.log(`  /api/memory/search mentioned: ${meta.hasMemorySearchRoute}`);
	console.log(`  share recovery codes mentioned: ${meta.hasShareRecoveryDocs}`);
	if (meta.identity) {
		console.log(`  agent: ${meta.identity.agentAddress ?? 'unknown'}`);
	}
	console.log('Saved docs/dkg-skill.md and docs/dkg-skill.meta.json');
}

main().catch((error) => {
	console.error(`Discovery failed: ${error instanceof Error ? error.message : String(error)}`);
	console.error('Set DKG_TEST_NODE_URL to a reachable dev/testnet node and retry.');
	process.exit(1);
});
