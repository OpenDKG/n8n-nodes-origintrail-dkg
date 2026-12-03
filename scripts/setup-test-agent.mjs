#!/usr/bin/env node
/**
 * Prepare a disposable DKG dev node for the live integration test.
 *
 * Requires a node-admin token:
 *   set DKG_ADMIN_TOKEN from `dkg auth show` (or ~/.dkg/auth.token)
 *   set DKG_TEST_NODE_URL (default http://127.0.0.1:19200)
 *
 * Creates a custodial agent (the node holds its key) and a curated Context
 * Graph, then writes test/integration/.env.local. The agent token is never
 * printed; it is written only to that gitignored file.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const baseUrl = (process.env.DKG_TEST_NODE_URL ?? 'http://127.0.0.1:19200').replace(/\/+$/, '');
const adminToken = process.env.DKG_ADMIN_TOKEN?.trim();

if (!adminToken) {
	console.error('DKG_ADMIN_TOKEN is required.');
	console.error('Get it with `dkg auth show` and pass the token line, not the comment line.');
	process.exit(1);
}

const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
const agentName = `n8n-e2e-agent-${stamp}`;
const contextGraphId = `n8n-e2e-${stamp}`;

async function post(pathname, token, body) {
	const response = await fetch(`${baseUrl}${pathname}`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${token}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify(body),
	});
	const text = await response.text();
	const parsed = text ? JSON.parse(text) : undefined;
	if (!response.ok) {
		throw new Error(`${pathname} -> HTTP ${response.status}: ${text.slice(0, 500)}`);
	}
	return parsed;
}

async function main() {
	const agent = await post('/api/agent/register', adminToken, {
		name: agentName,
		framework: 'n8n',
	});
	if (!agent?.authToken || !agent?.agentAddress) {
		throw new Error('Agent registration did not return authToken/agentAddress');
	}

	const contextGraph = await post('/api/context-graph/create', agent.authToken, {
		id: contextGraphId,
		name: `n8n E2E ${stamp}`,
		accessPolicy: 1,
	});

	const envPath = path.join(process.cwd(), 'test', 'integration', '.env.local');
	const env = [
		`DKG_TEST_NODE_URL=${baseUrl}`,
		`DKG_TEST_AUTH_TOKEN=${agent.authToken}`,
		`DKG_TEST_CG_ID=${contextGraphId}`,
		'DKG_TEST_ALLOW_WRITES=true',
		'',
	].join('\n');
	await writeFile(envPath, env, { encoding: 'utf8', mode: 0o600 });

	console.log(`Registered custodial agent: ${agent.agentAddress}`);
	console.log(`Created curated Context Graph: ${contextGraph?.created ?? contextGraphId}`);
	console.log(`Wrote local test env: ${envPath}`);
	console.log('Run: npm run test:integration');
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
});
