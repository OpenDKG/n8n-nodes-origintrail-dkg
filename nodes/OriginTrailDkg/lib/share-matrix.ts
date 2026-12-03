import { isRecord } from './errors';

export type ShareOutcomeKind =
	| 'shared'
	| 'shared_handoff_pending'
	| 'incomplete'
	| 'partial'
	| 'existing_job'
	| 'recovery_pending'
	| 'retry_same_asset'
	| 'post_commit_repair'
	| 'signer_unavailable'
	| 'unknown';

export interface ShareOutcome {
	kind: ShareOutcomeKind;
	message: string;
	jobId?: string;
	recoveryStatusUrl?: string;
	retryable?: boolean;
}

function recordOf(value: unknown): Record<string, unknown> {
	if (isRecord(value)) return value;
	if (typeof value === 'string') {
		try {
			const parsed = JSON.parse(value) as unknown;
			if (isRecord(parsed)) return parsed;
		} catch {
			// Not JSON; fall through.
		}
	}
	return {};
}

function readString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key];
	return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function nestedError(record: Record<string, unknown>): boolean {
	const errors = record.errors;
	return Array.isArray(errors) && errors.length > 0;
}

function diagnosticCode(record: Record<string, unknown>): string | undefined {
	const direct = readString(record, 'code');
	if (direct) return direct;
	const lastError = record.lastError;
	if (isRecord(lastError)) {
		return readString(lastError, 'diagnosticCode') ?? readString(lastError, 'code');
	}
	return undefined;
}

export function classifyShareResponse(status: number, body: unknown): ShareOutcome {
	const record = recordOf(body);
	const code = diagnosticCode(record);
	const swmShared = record.swmShared === true;
	const catalogHandoff = isRecord(record.catalogHandoff) ? record.catalogHandoff : undefined;
	const catalogPending = catalogHandoff?.state === 'pending';
	const jobId =
		readString(record, 'existingJobId') ??
		readString(record, 'jobId') ??
		readString(record, 'recoveryJobId') ??
		(catalogHandoff ? readString(catalogHandoff, 'recoveryJobId') : undefined);
	const recoveryStatusUrl =
		readString(record, 'recoveryStatusUrl') ??
		(catalogHandoff ? readString(catalogHandoff, 'recoveryStatusUrl') : undefined);
	const recoveryState = readString(record, 'recoveryState');
	const retryAction = readString(record, 'retryAction');
	const retryable = typeof record.retryable === 'boolean' ? record.retryable : undefined;

	if (status === 422 || code === 'KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE') {
		return {
			kind: 'signer_unavailable',
			message:
				'The node cannot sign the shared inventory for this asset. Configure the author signer and retry the same sealed asset; Working Memory was not consumed.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (status === 409) {
		return {
			kind: 'existing_job',
			message: 'Another share job holds this Knowledge Asset. Poll the existing job; do not resend.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (status === 207) {
		return {
			kind: 'partial',
			message: 'The share returned a partial result. Inspect item-level errors before continuing.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (status >= 200 && status < 300) {
		if (swmShared) {
			if (catalogPending) {
				return {
					kind: 'shared_handoff_pending',
					message:
						'The Shared Working Memory commit succeeded, but the catalog handoff is pending. Poll the recovery job; do not re-share.',
					jobId,
					recoveryStatusUrl,
				};
			}
			if (nestedError(record)) {
				return {
					kind: 'incomplete',
					message:
						'The share returned HTTP 200 but contains nested errors. Inspect the Knowledge Asset before retrying.',
					jobId,
					recoveryStatusUrl,
				};
			}
			return {
				kind: 'shared',
				message: 'Shared to Shared Working Memory.',
				jobId,
				recoveryStatusUrl,
			};
		}
		return {
			kind: 'incomplete',
			message:
				'The share did not confirm swmShared: true. Treat it as incomplete and inspect the Knowledge Asset.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (status === 503) {
		if (
			recoveryState === 'pending' ||
			recoveryStatusUrl ||
			retryAction === 'resume_existing_knowledge_asset'
		) {
			return {
				kind: 'recovery_pending',
				message:
					'The node owns a recovery job for this share. Poll it; do not replay the HTTP request.',
				jobId,
				recoveryStatusUrl,
			};
		}
		if (code === 'PROMOTE_POST_COMMIT_FAILURE') {
			return {
				kind: 'post_commit_repair',
				message:
					'The Shared Working Memory commit completed, but post-commit bookkeeping failed. The worker repairs it automatically; observe the recovery job and do not replay.',
				jobId,
				recoveryStatusUrl,
			};
		}
		if (retryable === true || code === 'PROMOTE_RETRYABLE_FAILURE') {
			return {
				kind: 'retry_same_asset',
				message:
					'A temporary prerequisite is unavailable. Wait for it to recover, then retry the same asset with the same Context Graph and name; never create a replacement.',
				jobId,
				recoveryStatusUrl,
				retryable: true,
			};
		}
	}

	if (code === 'PROMOTE_POST_COMMIT_FAILURE') {
		return {
			kind: 'post_commit_repair',
			message:
				'The share committed but post-commit bookkeeping failed. Observe the recovery job; do not replay.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (retryable === true || code === 'PROMOTE_RETRYABLE_FAILURE') {
		return {
			kind: 'retry_same_asset',
			message:
				'A temporary prerequisite is unavailable. Retry the same asset after it recovers; never create a replacement.',
			jobId,
			recoveryStatusUrl,
			retryable: true,
		};
	}

	return {
		kind: 'unknown',
		message: 'Unrecognized share response. Inspect the Knowledge Asset and its share job before retrying.',
		jobId,
		recoveryStatusUrl,
	};
}

export type ShareJobOutcomeKind =
	| 'succeeded'
	| 'pending'
	| 'repair_pending'
	| 'failed'
	| 'signer_unavailable'
	| 'unknown';

export interface ShareJobOutcome {
	kind: ShareJobOutcomeKind;
	message: string;
	jobId?: string;
	recoveryStatusUrl?: string;
}

/**
 * Classify a `GET /api/knowledge-assets/swm/share-jobs/{jobId}` body.
 * Handles both the direct job object and `{ job: {...} }`.
 */
export function classifyShareJob(body: unknown): ShareJobOutcome {
	const outer = recordOf(body);
	const job = isRecord(outer.job) ? outer.job : outer;
	const state = (readString(job, 'state') ?? readString(job, 'status') ?? '').toLowerCase();
	const code = diagnosticCode(job);
	const jobId =
		readString(job, 'jobId') ??
		readString(job, 'id') ??
		readString(outer, 'jobId') ??
		readString(outer, 'recoveryJobId');
	const recoveryStatusUrl =
		readString(job, 'recoveryStatusUrl') ?? readString(outer, 'recoveryStatusUrl');
	const lastError = isRecord(job.lastError) ? job.lastError : undefined;
	const lastErrorCode = lastError ? readString(lastError, 'code') : undefined;
	const lastErrorMessage = lastError ? readString(lastError, 'message') : undefined;

	if (code === 'PROMOTE_POST_COMMIT_FAILURE') {
		return {
			kind: 'repair_pending',
			message:
				'The share committed but post-commit bookkeeping failed. The worker repairs it automatically; observe the job and do not replay.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (
		state === 'succeeded' ||
		state === 'success' ||
		state === 'finalized' ||
		state === 'complete' ||
		state === 'completed'
	) {
		return {
			kind: 'succeeded',
			message: 'Share job completed.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (
		state === 'queued' ||
		state === 'running' ||
		state === 'pending' ||
		state === 'accepted' ||
		state === 'failed_retrying'
	) {
		return {
			kind: 'pending',
			message: 'Share job is still running. Poll it; do not resend.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (code === 'KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE') {
		return {
			kind: 'signer_unavailable',
			message:
				'The node cannot sign the shared inventory for this asset. Configure the author signer and retry the same sealed asset.',
			jobId,
			recoveryStatusUrl,
		};
	}

	if (state === 'failed' || state === 'error') {
		return {
			kind: 'failed',
			message:
				lastErrorMessage ??
				`Share job failed${lastErrorCode ? ` (${lastErrorCode})` : ''}. Inspect the job before retrying.`,
			jobId,
			recoveryStatusUrl,
		};
	}

	return {
		kind: 'unknown',
		message: 'Unrecognized share job state. Inspect the job and do not resend blindly.',
		jobId,
		recoveryStatusUrl,
	};
}
