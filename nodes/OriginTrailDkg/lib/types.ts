import type { IDataObject } from 'n8n-workflow';

export interface Quad {
	subject: string;
	predicate: string;
	object: string;
}

export interface Identity {
	agentAddress?: string;
	peerId?: string;
	[key: string]: unknown;
}

export interface AssetDescriptor {
	state?: string;
	status?: string;
	memoryLayer?: string;
	swmShared?: boolean;
	[key: string]: unknown;
}

export type DkgMethod = 'GET' | 'POST';

export interface DkgRequest {
	method: DkgMethod;
	path: string;
	body?: IDataObject | IDataObject[] | string;
	qs?: Record<string, string | number | boolean | undefined>;
}

export type DkgHttp = (request: DkgRequest) => Promise<unknown>;
