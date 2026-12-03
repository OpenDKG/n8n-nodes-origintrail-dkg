import { describe, expect, it, vi } from 'vitest';
import { DkgClient } from '../nodes/OriginTrailDkg/lib/client';
import { DkgApiError } from '../nodes/OriginTrailDkg/lib/errors';
import type { DkgRequest } from '../nodes/OriginTrailDkg/lib/types';

function mockHttp(handler: (request: DkgRequest) => Promise<unknown>) {
	return vi.fn(handler);
}

describe('DkgClient', () => {
	it('caches identity per client, not globally', async () => {
		const http = mockHttp(async () => ({ agentAddress: '0xabc' }));
		const first = new DkgClient(http);
		const second = new DkgClient(http);

		await first.identity();
		await first.identity();
		expect(http).toHaveBeenCalledTimes(1);

		await second.identity();
		expect(http).toHaveBeenCalledTimes(2);
	});

	it('returns null when inspect gets 404', async () => {
		const http = mockHttp(async () => {
			throw new DkgApiError('not found', { status: 404 });
		});
		const client = new DkgClient(http);
		await expect(client.inspect('cg-1', 'missing')).resolves.toBeNull();
	});

	it('sends the full share body and never a publish route', async () => {
		const http = mockHttp(async () => ({ swmShared: true }));
		const client = new DkgClient(http);
		await client.share('cg-1', 'finding-1');

		expect(http).toHaveBeenCalledWith({
			method: 'POST',
			path: '/api/knowledge-assets/finding-1/swm/share',
			body: { contextGraphId: 'cg-1', entities: 'all' },
			qs: undefined,
		});
	});

	it('passes agentAddress for Working Memory queries', async () => {
		const http = mockHttp(async () => ({ result: { bindings: [] } }));
		const client = new DkgClient(http);
		await client.query({
			contextGraphId: 'cg-1',
			view: 'working-memory',
			sparql: 'SELECT * WHERE { ?s ?p ?o }',
			agentAddress: '0xabc',
			includeSharedMemory: true,
		});

		const request = http.mock.calls[0][0];
		expect(request.body).toMatchObject({
			contextGraphId: 'cg-1',
			view: 'working-memory',
			agentAddress: '0xabc',
			includeSharedMemory: true,
		});
	});

	it('uses the share job status route', async () => {
		const http = mockHttp(async () => ({ state: 'succeeded' }));
		const client = new DkgClient(http);
		await client.shareJob('job-1');
		expect(http).toHaveBeenCalledWith({
			method: 'GET',
			path: '/api/knowledge-assets/swm/share-jobs/job-1',
			body: undefined,
			qs: undefined,
		});
	});
});
