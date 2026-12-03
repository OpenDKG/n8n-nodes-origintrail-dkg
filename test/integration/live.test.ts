/* eslint-disable @n8n/community-nodes/no-restricted-globals */
/* eslint-disable @n8n/community-nodes/no-restricted-imports */
/* eslint-disable @n8n/community-nodes/require-node-api-error */
// Test-only harness: it is not part of the published node package.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

try {
	const envText = readFileSync(new URL('./.env.local', import.meta.url), 'utf8');
	for (const line of envText.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const equals = trimmed.indexOf('=');
		if (equals < 1) continue;
		const key = trimmed.slice(0, equals);
		const value = trimmed.slice(equals + 1);
		if (!process.env[key]) process.env[key] = value;
	}
} catch {
	// No local env file: the suite stays skipped.
}
import { DkgClient } from '../../nodes/OriginTrailDkg/lib/client';
import { DkgApiError } from '../../nodes/OriginTrailDkg/lib/errors';
import { buildFindingQuads, buildKeywordQuery } from '../../nodes/OriginTrailDkg/lib/quads';
import type { DkgHttp } from '../../nodes/OriginTrailDkg/lib/types';

const baseUrl = (process.env.DKG_TEST_NODE_URL ?? '').replace(/\/+$/, '');
const token = process.env.DKG_TEST_AUTH_TOKEN ?? process.env.DKG_AUTH_TOKEN ?? '';
const contextGraphId = process.env.DKG_TEST_CG_ID ?? '';
const allowWrites = process.env.DKG_TEST_ALLOW_WRITES === 'true';
const live = Boolean(baseUrl && token && contextGraphId && allowWrites);

function makeClient(): DkgClient {
	const http: DkgHttp = async (request) => {
		const url = new URL(`${baseUrl}${request.path}`);
		for (const [key, value] of Object.entries(request.qs ?? {})) {
			if (value !== undefined) url.searchParams.set(key, String(value));
		}
		const response = await fetch(url, {
			method: request.method,
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
			},
			body: request.body === undefined ? undefined : JSON.stringify(request.body),
		});
		const text = await response.text();
		const body = text ? (JSON.parse(text) as unknown) : undefined;
		if (!response.ok) {
			throw new DkgApiError(`HTTP ${response.status}: ${text.slice(0, 500)}`, {
				status: response.status,
				body,
			});
		}
		return body;
	};

	return new DkgClient(http);
}

describe.skipIf(!live)('live DKG lifecycle', () => {
	let client: DkgClient;
	let kaName: string;
	let created = false;

	beforeAll(() => {
		client = makeClient();
		kaName = `${process.env.DKG_TEST_KA_PREFIX ?? 'n8n-e2e'}-${Date.now().toString(36)}`;
	});

	afterAll(async () => {
		if (!created) return;
		try {
			await client.discard(contextGraphId, kaName);
		} catch {
			// Best-effort cleanup; the test output is more useful than a cleanup error.
		}
	});

	it(
		'runs WM -> finalize -> SWM -> pull -> update -> discard',
		async () => {
			const identity = await client.identity();
			expect(identity.agentAddress).toBeTruthy();

			await client.create(contextGraphId, kaName);
			created = true;

			const quads = buildFindingQuads({
				topic: `E2E finding ${kaName}`,
				summary: 'Live integration test for the OriginTrail DKG n8n node.',
				sourceUrl: 'https://docs.origintrail.io/',
				claims: { layer: 'WM' },
				author: identity.agentAddress,
			});
			await client.write(contextGraphId, kaName, quads);

			const sealed = (await client.finalize(contextGraphId, kaName)) as Record<string, unknown>;
			expect(sealed.merkleRoot).toBeTruthy();

			let share: Record<string, unknown>;
			try {
				share = (await client.share(contextGraphId, kaName)) as Record<string, unknown>;
			} catch (error) {
				if (error instanceof DkgApiError) {
					throw new Error(
						`Share failed (HTTP ${error.status ?? '?'}): ${error.message}. ` +
							'Use a disposable local/dev Context Graph and confirm the node can sign shares.',
					);
				}
				throw error;
			}
			expect(share.swmShared).toBe(true);

			const descriptor = await client.inspect(
				contextGraphId,
				kaName,
				identity.agentAddress,
			);
			expect(descriptor).not.toBeNull();

			const query = (await client.query({
				contextGraphId,
				view: 'shared-working-memory',
				sparql: buildKeywordQuery('Live integration test', 5),
				agentAddress: identity.agentAddress,
			})) as Record<string, unknown>;
			expect(query).toBeTruthy();

			await client.pullFrom({
				contextGraphId,
				name: kaName,
				layer: 'swm',
				onConflict: 'reject',
			});
			await client.write(contextGraphId, kaName, [
				{
					subject: `urn:dkg:entity:${kaName}`,
					predicate: 'https://schema.org/description',
					object: '"Updated by the live integration test"',
				},
			]);
			await client.finalize(contextGraphId, kaName);
			await client.discard(contextGraphId, kaName);
			created = false;
		},
		90_000,
	);
});
