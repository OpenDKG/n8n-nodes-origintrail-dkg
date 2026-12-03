export interface DkgErrorOptions {
	status?: number;
	code?: string;
	body?: unknown;
	retryable?: boolean;
}

export class DkgApiError extends Error {
	readonly status?: number;
	readonly code?: string;
	readonly body?: unknown;
	readonly retryable?: boolean;

	constructor(message: string, options: DkgErrorOptions = {}) {
		super(message);
		this.name = 'DkgApiError';
		this.status = options.status;
		this.code = options.code;
		this.body = options.body;
		this.retryable = options.retryable;
	}
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBody(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	try {
		return JSON.parse(value) as unknown;
	} catch {
		return value;
	}
}

function readString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key];
	return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readNumber(record: Record<string, unknown>, key: string): number | undefined {
	const value = record[key];
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (typeof value === 'string' && value.trim() !== '') {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) return parsed;
	}
	return undefined;
}

export function bodyCode(body: unknown): string | undefined {
	if (!isRecord(body)) return undefined;
	const direct = readString(body, 'code');
	if (direct) return direct;
	const error = body.error;
	if (isRecord(error)) {
		const nested = readString(error, 'code');
		if (nested) return nested;
	}
	const lastError = body.lastError;
	if (isRecord(lastError)) {
		const diagnostic = readString(lastError, 'diagnosticCode');
		if (diagnostic) return diagnostic;
		const nested = readString(lastError, 'code');
		if (nested) return nested;
	}
	return undefined;
}

export function toDkgApiError(error: unknown): DkgApiError {
	if (error instanceof DkgApiError) return error;

	if (isRecord(error)) {
		const body = parseBody(error.body);
		const status = readNumber(error, 'httpCode') ?? readNumber(error, 'statusCode');
		const code = bodyCode(body) ?? readString(error, 'code');
		const message =
			readString(error, 'message') ??
			readString(error, 'description') ??
			'OriginTrail DKG request failed';
		const retryable = typeof error.retryable === 'boolean' ? error.retryable : undefined;
		return new DkgApiError(message, { status, code, body, retryable });
	}

	if (error instanceof Error) return new DkgApiError(error.message);
	return new DkgApiError(String(error));
}
