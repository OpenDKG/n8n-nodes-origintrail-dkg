import type { IExecuteFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { OriginTrailDkg } from '../nodes/OriginTrailDkg/OriginTrailDkg.node';

function makeExecuteCtx(
	params: Record<string, unknown>,
	httpHandler: (options: IHttpRequestOptions) => Promise<unknown>,
	credentials: Record<string, unknown> = {
		baseUrl: 'http://127.0.0.1:9200',
		defaultContextGraphId: 'cg-default',
	},
): IExecuteFunctions {
	return {
		getInputData: () => [{ json: {} }],
		getCredentials: vi.fn().mockResolvedValue(credentials),
		getNodeParameter: (name: string, _itemIndex: number, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getNode: () => ({ name: 'OriginTrail DKG' }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: vi.fn(
				async (_credName: string, options: IHttpRequestOptions) => httpHandler(options),
			),
		},
	} as unknown as IExecuteFunctions;
}

describe('OriginTrailDkg node execution', () => {
	it('falls back to credential defaultContextGraphId and passes agentAddress to inspect in stageFinding', async () => {
		const calls: IHttpRequestOptions[] = [];
		const ctx = makeExecuteCtx(
			{
				resource: 'agentMemory',
				operation: 'stageFinding',
				contextGraphId: '',
				kaName: 'test-finding',
				topic: 'Test Topic',
				summary: 'Test Summary',
				sealAfterWrite: true,
				updateMode: 'fail_if_shared',
			},
			async (options) => {
				calls.push(options);
				if (options.url === '/api/agent/identity') return { agentAddress: '0xagent123' };
				if (options.url === '/api/knowledge-assets/test-finding') {
					return { state: 'draft', memoryLayer: 'working-memory' };
				}
				if (options.url === '/api/knowledge-assets/test-finding/wm/write') return { ok: true };
				if (options.url === '/api/knowledge-assets/test-finding/wm/finalize') {
					return { assertionUri: 'urn:assertion:1', merkleRoot: '0xroot' };
				}
				throw new Error(`Unexpected request: ${options.url}`);
			},
		);

		const node = new OriginTrailDkg();
		const [output] = await node.execute.call(ctx);

		expect(output).toHaveLength(1);
		expect(output[0].json.provenance).toMatchObject({
			contextGraphId: 'cg-default',
			kaName: 'test-finding',
			author: '0xagent123',
			merkleRoot: '0xroot',
		});

		const inspectCall = calls.find((c) => c.url === '/api/knowledge-assets/test-finding');
		expect(inspectCall?.qs).toEqual({
			contextGraphId: 'cg-default',
			agentAddress: '0xagent123',
		});
	});

	it('respects simplify=false in recallMemory by including raw response', async () => {
		const rawResponse = {
			result: {
				type: 'bindings',
				bindings: [{ s: 'urn:s', p: 'https://schema.org/name', o: '"Curator"' }],
			},
		};
		const ctx = makeExecuteCtx(
			{
				resource: 'agentMemory',
				operation: 'recallMemory',
				contextGraphId: 'cg-1',
				query: 'Curator',
				limit: 10,
				memoryScope: 'swm',
				simplify: false,
			},
			async (options) => {
				if (options.url === '/api/agent/identity') return { agentAddress: '0xagent123' };
				if (options.url === '/api/query') return rawResponse;
				throw new Error(`Unexpected request: ${options.url}`);
			},
		);

		const node = new OriginTrailDkg();
		const [output] = await node.execute.call(ctx);

		expect(output[0].json.data).toMatchObject({
			hits: [{ s: 'urn:s', p: 'https://schema.org/name', o: '"Curator"' }],
			raw: rawResponse,
		});
	});

	it('rejects empty quads list in lifecycle writeQuads', async () => {
		const ctx = makeExecuteCtx(
			{
				resource: 'lifecycle',
				operation: 'writeQuads',
				contextGraphId: 'cg-1',
				kaName: 'test-ka',
				quads: { quad: [] },
			},
			async () => ({}),
		);

		const node = new OriginTrailDkg();
		await expect(node.execute.call(ctx)).rejects.toThrow(/At least one quad is required/);
	});
});
