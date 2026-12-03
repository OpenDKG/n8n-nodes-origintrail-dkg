import type { IExecuteFunctions, IDataObject } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { DkgClient } from '../nodes/OriginTrailDkg/lib/client';
import { DkgApiError } from '../nodes/OriginTrailDkg/lib/errors';
import { runShare } from '../nodes/OriginTrailDkg/OriginTrailDkg.node';

function makeCtx(overrides: Record<string, unknown> = {}): IExecuteFunctions {
	const params: Record<string, unknown> = {
		kaName: 'test-ka',
		confirmCuratorShare: true,
		approvalNonce: '',
		approvedBy: '',
		approvedAt: '',
		...overrides,
	};
	return {
		getNodeParameter: (name: string, _itemIndex: number, fallback?: unknown) =>
			params[name] ?? fallback,
		getNode: () => ({ name: 'OriginTrail DKG' }),
	} as unknown as IExecuteFunctions;
}

function makeClient(overrides: Partial<DkgClient> = {}): DkgClient {
	return {
		share: vi.fn(),
		shareJob: vi.fn(),
		reconcileShares: vi.fn(),
		...overrides,
	} as unknown as DkgClient;
}

describe('runShare recovery', () => {
	it('returns a normal successful share', async () => {
		const client = makeClient({
			share: vi.fn().mockResolvedValue({ swmShared: true }),
		} as unknown as Partial<DkgClient>);

		const result = (await runShare(makeCtx(), client, 0, 'cg-1')) as IDataObject;
		expect(result.data).toMatchObject({ outcome: 'shared' });
		expect(result.provenance).toMatchObject({ swmShared: true, handoffPending: false });
	});

	it('polls an existing job instead of resending', async () => {
		const share = vi
			.fn()
			.mockRejectedValueOnce(
				new DkgApiError('conflict', { status: 409, body: { existingJobId: 'job-1' } }),
			);
		const shareJob = vi.fn().mockResolvedValue({ state: 'succeeded', jobId: 'job-1' });
		const client = makeClient({ share, shareJob } as unknown as Partial<DkgClient>);

		const result = (await runShare(makeCtx(), client, 0, 'cg-1')) as IDataObject;
		expect(share).toHaveBeenCalledTimes(1);
		expect(shareJob).toHaveBeenCalledWith('job-1');
		expect(result.data).toMatchObject({ outcome: 'shared', jobId: 'job-1' });
	});

	it('polls a recovery job instead of replaying', async () => {
		const share = vi.fn().mockRejectedValueOnce(
			new DkgApiError('busy', {
				status: 503,
				body: {
					recoveryState: 'pending',
					recoveryJobId: 'job-3',
					recoveryStatusUrl: '/api/knowledge-assets/swm/share-jobs/job-3',
				},
			}),
		);
		const shareJob = vi.fn().mockResolvedValue({ state: 'succeeded', jobId: 'job-3' });
		const client = makeClient({ share, shareJob } as unknown as Partial<DkgClient>);

		const result = (await runShare(makeCtx(), client, 0, 'cg-1')) as IDataObject;
		expect(share).toHaveBeenCalledTimes(1);
		expect(shareJob).toHaveBeenCalledWith('job-3');
		expect(result.data).toMatchObject({ outcome: 'shared', jobId: 'job-3' });
	});

	it('treats a post-commit repair as a committed handoff', async () => {
		const client = makeClient({
			share: vi.fn().mockRejectedValue(
				new DkgApiError('post-commit', {
					status: 503,
					body: { code: 'PROMOTE_POST_COMMIT_FAILURE' },
				}),
			),
		} as unknown as Partial<DkgClient>);

		const result = (await runShare(makeCtx(), client, 0, 'cg-1')) as IDataObject;
		expect(result.data).toMatchObject({ outcome: 'handoff_pending' });
		expect(result.provenance).toMatchObject({ handoffPending: true, swmShared: true });
	});

	it('preserves a pending catalog handoff as a successful commit', async () => {
		const client = makeClient({
			share: vi.fn().mockResolvedValue({
				swmShared: true,
				catalogHandoff: {
					state: 'pending',
					recoveryJobId: 'job-2',
					recoveryStatusUrl: '/api/knowledge-assets/swm/share-jobs/job-2',
				},
			}),
		} as unknown as Partial<DkgClient>);

		const result = (await runShare(makeCtx(), client, 0, 'cg-1')) as IDataObject;
		expect(result.data).toMatchObject({ outcome: 'handoff_pending', jobId: 'job-2' });
		expect(result.provenance).toMatchObject({ handoffPending: true, swmShared: true });
	});

	it('fails closed without Curator confirmation', async () => {
		const client = makeClient();
		await expect(runShare(makeCtx({ confirmCuratorShare: false }), client, 0, 'cg-1')).rejects.toThrow(
			/Confirm Curator Share must be true/,
		);
	});
});
