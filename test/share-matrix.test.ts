import { describe, expect, it } from 'vitest';
import { classifyShareJob, classifyShareResponse } from '../nodes/OriginTrailDkg/lib/share-matrix';

describe('classifyShareResponse', () => {
	it('confirms a clean share', () => {
		const outcome = classifyShareResponse(200, { swmShared: true, promotedCount: 2 });
		expect(outcome.kind).toBe('shared');
	});

	it('treats a pending catalog handoff as a successful commit', () => {
		const outcome = classifyShareResponse(200, {
			swmShared: true,
			catalogHandoff: {
				state: 'pending',
				reason: 'inactive-lane',
				recoveryJobId: 'job-1',
				recoveryStatusUrl: '/api/knowledge-assets/swm/share-jobs/job-1',
			},
		});
		expect(outcome.kind).toBe('shared_handoff_pending');
		expect(outcome.jobId).toBe('job-1');
		expect(outcome.recoveryStatusUrl).toContain('job-1');
	});

	it('rejects HTTP 200 without swmShared true', () => {
		expect(classifyShareResponse(200, { swmShared: false }).kind).toBe('incomplete');
	});

	it('rejects HTTP 200 with nested errors', () => {
		const outcome = classifyShareResponse(200, {
			swmShared: true,
			errors: [{ message: 'partial failure' }],
		});
		expect(outcome.kind).toBe('incomplete');
	});

	it('surfaces 207 partial results', () => {
		expect(classifyShareResponse(207, {}).kind).toBe('partial');
	});

	it('polls an existing job on 409', () => {
		const outcome = classifyShareResponse(409, { existingJobId: 'job-409' });
		expect(outcome.kind).toBe('existing_job');
		expect(outcome.jobId).toBe('job-409');
	});

	it('polls recovery instead of replaying on 503', () => {
		const outcome = classifyShareResponse(503, {
			recoveryState: 'pending',
			recoveryJobId: 'job-503',
			recoveryStatusUrl: '/api/knowledge-assets/swm/share-jobs/job-503',
		});
		expect(outcome.kind).toBe('recovery_pending');
		expect(outcome.jobId).toBe('job-503');
	});

	it('retries the same asset only for a retryable failure', () => {
		const outcome = classifyShareResponse(503, {
			code: 'PROMOTE_RETRYABLE_FAILURE',
			retryable: true,
		});
		expect(outcome.kind).toBe('retry_same_asset');
		expect(outcome.retryable).toBe(true);
	});

	it('does not replay a post-commit failure', () => {
		const outcome = classifyShareResponse(503, {
			lastError: { diagnosticCode: 'PROMOTE_POST_COMMIT_FAILURE' },
		});
		expect(outcome.kind).toBe('post_commit_repair');
	});

	it('maps a missing signer to an operator action', () => {
		const outcome = classifyShareResponse(422, {
			code: 'KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE',
		});
		expect(outcome.kind).toBe('signer_unavailable');
		expect(outcome.message).toContain('signer');
	});

	it('parses a JSON string body', () => {
		const outcome = classifyShareResponse(200, JSON.stringify({ swmShared: true }));
		expect(outcome.kind).toBe('shared');
	});
});

describe('classifyShareJob', () => {
	it('recognizes a succeeded job', () => {
		const outcome = classifyShareJob({ state: 'succeeded', jobId: 'job-1' });
		expect(outcome.kind).toBe('succeeded');
		expect(outcome.jobId).toBe('job-1');
	});

	it('recognizes queued and running jobs as pending', () => {
		expect(classifyShareJob({ state: 'queued' }).kind).toBe('pending');
		expect(classifyShareJob({ state: 'running' }).kind).toBe('pending');
		expect(classifyShareJob({ state: 'failed_retrying' }).kind).toBe('pending');
	});

	it('recognizes a post-commit repair', () => {
		const outcome = classifyShareJob({
			state: 'failed',
			lastError: { diagnosticCode: 'PROMOTE_POST_COMMIT_FAILURE' },
		});
		expect(outcome.kind).toBe('repair_pending');
	});

	it('recognizes a missing signer', () => {
		const outcome = classifyShareJob({
			state: 'failed',
			lastError: { code: 'KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE' },
		});
		expect(outcome.kind).toBe('signer_unavailable');
	});

	it('recognizes a terminal failure', () => {
		const outcome = classifyShareJob({
			state: 'failed',
			lastError: { code: 'SOME_FAILURE', message: 'boom' },
		});
		expect(outcome.kind).toBe('failed');
		expect(outcome.message).toContain('boom');
	});

	it('unwraps a nested job object', () => {
		const outcome = classifyShareJob({ job: { state: 'succeeded', id: 'job-2' } });
		expect(outcome.kind).toBe('succeeded');
		expect(outcome.jobId).toBe('job-2');
	});
});
