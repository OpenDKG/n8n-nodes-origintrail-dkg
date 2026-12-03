import { DkgApiError, toDkgApiError } from './errors';
import type { AssetDescriptor, DkgHttp, Identity, Quad } from './types';

export interface QueryOptions {
	contextGraphId: string;
	view: 'working-memory' | 'shared-working-memory';
	sparql: string;
	agentAddress?: string;
	includeSharedMemory?: boolean;
}

export interface PullFromOptions {
	contextGraphId: string;
	name: string;
	layer: 'swm' | 'vm';
	onConflict?: 'reject' | 'replace';
}

export class DkgClient {
	private identityPromise?: Promise<Identity>;

	constructor(private readonly http: DkgHttp) {}

	private async request<T>(
		method: 'GET' | 'POST',
		path: string,
		body?: unknown,
		qs?: Record<string, string | number | boolean | undefined>,
	): Promise<T> {
		try {
			const response = await this.http({
				method,
				path,
				body: body as never,
				qs,
			});
			return response as T;
		} catch (error) {
			throw toDkgApiError(error);
		}
	}

	/**
	 * Per-client (per-execution) identity cache. Never use a module-level
	 * variable: two n8n credentials can point at different nodes or agents.
	 */
	identity(): Promise<Identity> {
		if (!this.identityPromise) {
			this.identityPromise = this.request<Identity>('GET', '/api/agent/identity');
		}
		return this.identityPromise;
	}

	async inspect(
		contextGraphId: string,
		name: string,
		agentAddress?: string,
	): Promise<AssetDescriptor | null> {
		try {
			return await this.request<AssetDescriptor>(
				'GET',
				`/api/knowledge-assets/${encodeURIComponent(name)}`,
				undefined,
				{ contextGraphId, agentAddress },
			);
		} catch (error) {
			if (error instanceof DkgApiError && error.status === 404) return null;
			return Promise.reject(error);
		}
	}

	create(contextGraphId: string, name: string): Promise<unknown> {
		return this.request('POST', '/api/knowledge-assets', { contextGraphId, name });
	}

	write(contextGraphId: string, name: string, quads: Quad[]): Promise<unknown> {
		return this.request('POST', `/api/knowledge-assets/${encodeURIComponent(name)}/wm/write`, {
			contextGraphId,
			quads,
		});
	}

	finalize(contextGraphId: string, name: string): Promise<unknown> {
		return this.request(
			'POST',
			`/api/knowledge-assets/${encodeURIComponent(name)}/wm/finalize`,
			{ contextGraphId },
		);
	}

	share(contextGraphId: string, name: string): Promise<unknown> {
		return this.request(
			'POST',
			`/api/knowledge-assets/${encodeURIComponent(name)}/swm/share`,
			{ contextGraphId, entities: 'all' },
		);
	}

	shareAsync(contextGraphId: string, name: string): Promise<unknown> {
		return this.request(
			'POST',
			`/api/knowledge-assets/${encodeURIComponent(name)}/swm/share-async`,
			{ contextGraphId },
		);
	}

	pullFrom(options: PullFromOptions): Promise<unknown> {
		return this.request(
			'POST',
			`/api/knowledge-assets/${encodeURIComponent(options.name)}/wm/pull-from`,
			{
				contextGraphId: options.contextGraphId,
				layer: options.layer,
				onConflict: options.onConflict ?? 'reject',
			},
		);
	}

	discard(contextGraphId: string, name: string): Promise<unknown> {
		return this.request(
			'POST',
			`/api/knowledge-assets/${encodeURIComponent(name)}/wm/discard`,
			{ contextGraphId },
		);
	}

	query(options: QueryOptions): Promise<unknown> {
		const body: Record<string, unknown> = {
			contextGraphId: options.contextGraphId,
			view: options.view,
			sparql: options.sparql,
		};
		if (options.agentAddress) body.agentAddress = options.agentAddress;
		if (options.includeSharedMemory !== undefined) {
			body.includeSharedMemory = options.includeSharedMemory;
		}
		return this.request('POST', '/api/query', body);
	}

	memorySearch(query: string, limit = 20, memoryLayers?: string[]): Promise<unknown> {
		const body: Record<string, unknown> = { query, limit };
		if (memoryLayers && memoryLayers.length > 0) body.memoryLayers = memoryLayers;
		return this.request('POST', '/api/memory/search', body);
	}

	shareJob(jobId: string): Promise<unknown> {
		return this.request(
			'GET',
			`/api/knowledge-assets/swm/share-jobs/${encodeURIComponent(jobId)}`,
		);
	}

	reconcileShares(): Promise<unknown> {
		return this.request('GET', '/api/knowledge-assets/swm/share-jobs/reconcile');
	}
}
