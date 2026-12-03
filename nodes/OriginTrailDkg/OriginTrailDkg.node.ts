import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';
import { DkgClient } from './lib/client';
import { DkgApiError, isRecord } from './lib/errors';
import { buildFindingQuads, buildKeywordQuery, isQuad, slugifyKaName } from './lib/quads';
import { buildProvenance } from './lib/provenance';
import { classifyAsset, planStage, type StageUpdateMode } from './lib/state-machine';
import {
	classifyShareJob,
	classifyShareResponse,
	type ShareJobOutcome,
} from './lib/share-matrix';
import type { DkgHttp, Identity, Quad } from './lib/types';

function stringParam(
	ctx: IExecuteFunctions,
	name: string,
	itemIndex: number,
	fallback = '',
): string {
	const value = ctx.getNodeParameter(name, itemIndex, fallback);
	if (typeof value === 'string') return value;
	if (value === undefined || value === null) return fallback;
	return String(value);
}

function numberParam(
	ctx: IExecuteFunctions,
	name: string,
	itemIndex: number,
	fallback: number,
): number {
	const value = ctx.getNodeParameter(name, itemIndex, fallback);
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function booleanParam(
	ctx: IExecuteFunctions,
	name: string,
	itemIndex: number,
	fallback: boolean,
): boolean {
	const value = ctx.getNodeParameter(name, itemIndex, fallback);
	return typeof value === 'boolean' ? value : Boolean(value);
}

function errorMessage(error: unknown): string {
	if (error instanceof Error) return error.message;
	return String(error);
}

function asJson(value: unknown): IDataObject {
	if (isRecord(value)) return value as IDataObject;
	return { value } as IDataObject;
}

export function extractBindings(response: unknown): IDataObject[] {
	if (!isRecord(response)) return [];
	const result = isRecord(response.result) ? response.result : undefined;
	const results = isRecord(response.results) ? response.results : undefined;
	const rawBindings = result?.bindings ?? results?.bindings ?? response.bindings;
	if (!Array.isArray(rawBindings)) return [];

	return rawBindings.map((row) => {
		const output: IDataObject = {};
		if (!isRecord(row)) return output;
		for (const [key, cell] of Object.entries(row)) {
			if (isRecord(cell) && 'value' in cell) {
				output[key] = String(cell.value);
			} else if (cell !== null && cell !== undefined) {
				output[key] = String(cell);
			}
		}
		return output;
	});
}

async function createClient(ctx: IExecuteFunctions, baseUrl: string): Promise<DkgClient> {
	const http: DkgHttp = async (request) => {
		const options: IHttpRequestOptions = {
			method: request.method,
			baseURL: baseUrl,
			url: request.path,
			qs: request.qs,
			body: request.body,
			json: true,
		};
		return (await ctx.helpers.httpRequestWithAuthentication.call(
			ctx,
			'originTrailDkgApi',
			options,
		)) as unknown;
	};
	return new DkgClient(http);
}

function contextGraphProperty(show: Record<string, string[]>): INodeProperties {
	return {
		displayName: 'Context Graph ID',
		name: 'contextGraphId',
		type: 'string',
		default: '',
		description:
			'Exact DKG Context Graph ID. Leave empty to use the Default Context Graph ID from the credential.',
		displayOptions: { show },
	};
}

const kaNameProperty: INodeProperties = {
	displayName: 'Knowledge Asset Name',
	name: 'kaName',
	type: 'string',
	default: '',
	description:
		'Stable lowercase slug for the Knowledge Asset. Leave empty on Stage Finding to derive it from the topic.',
	displayOptions: {
		show: {
			resource: ['agentMemory', 'lifecycle'],
			operation: [
				'stageFinding',
				'shareToTeam',
				'createDraft',
				'writeQuads',
				'finalizeDraft',
				'shareDraft',
				'pullFrom',
				'discardDraft',
				'inspectAsset',
			],
		},
	},
};

const confirmShareProperty: INodeProperties = {
	displayName: 'Confirm Curator Share',
	name: 'confirmCuratorShare',
	type: 'boolean',
	default: false,
	description:
		'Whether to confirm that a Curator approved this SHARE. The operation fails closed when this is false.',
	displayOptions: {
		show: {
			resource: ['agentMemory', 'lifecycle'],
			operation: ['shareToTeam', 'shareDraft'],
		},
	},
};

const approvalProperties: INodeProperties[] = [
	{
		displayName: 'Approval Nonce',
		name: 'approvalNonce',
		type: 'string',
		default: '',
		description:
			'Optional audit nonce from the approval workflow. Never a substitute for the approval gate.',
		displayOptions: {
			show: {
				resource: ['agentMemory', 'lifecycle'],
				operation: ['shareToTeam', 'shareDraft'],
			},
		},
	},
	{
		displayName: 'Approved By',
		name: 'approvedBy',
		type: 'string',
		default: '',
		description: 'Optional identifier of the approver, for the audit record',
		displayOptions: {
			show: {
				resource: ['agentMemory', 'lifecycle'],
				operation: ['shareToTeam', 'shareDraft'],
			},
		},
	},
	{
		displayName: 'Approved At',
		name: 'approvedAt',
		type: 'string',
		default: '',
		description: 'Optional ISO timestamp of the approval, for the audit record',
		displayOptions: {
			show: {
				resource: ['agentMemory', 'lifecycle'],
				operation: ['shareToTeam', 'shareDraft'],
			},
		},
	},
];

export class OriginTrailDkg implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'OriginTrail DKG',
		name: 'originTrailDkg',
		icon: { light: 'file:origintrail.svg', dark: 'file:origintrail.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'Stage, recall and share knowledge in OriginTrail DKG v10 Working and Shared Working Memory.',
		defaults: {
			name: 'OriginTrail DKG',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'originTrailDkgApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Agent Memory', value: 'agentMemory' },
					{ name: 'Graph Query', value: 'graphQuery' },
					{ name: 'Knowledge Asset Lifecycle', value: 'lifecycle' },
				],
				default: 'agentMemory',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['agentMemory'] } },
				options: [
					{
						name: 'Recall Memory',
						value: 'recallMemory',
						action: 'Recall DKG memory with provenance citations',
					},
					{
						name: 'Share to Team',
						value: 'shareToTeam',
						action: 'Share a finalized knowledge asset to team shared working memory',
					},
					{
						name: 'Stage Finding',
						value: 'stageFinding',
						action: 'Stage a research finding in dkg working memory',
					},
				],
				default: 'stageFinding',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['lifecycle'] } },
				options: [
					{ name: 'Check Job Status', value: 'jobStatus', action: 'Check a share job status' },
					{ name: 'Create Draft', value: 'createDraft', action: 'Create a working memory draft' },
					{ name: 'Discard Draft', value: 'discardDraft', action: 'Discard a working memory draft' },
					{
						name: 'Finalize / Seal',
						value: 'finalizeDraft',
						action: 'Finalize and seal a working memory draft',
					},
					{
						name: 'Inspect Asset',
						value: 'inspectAsset',
						action: 'Inspect a knowledge asset lifecycle',
					},
					{
						name: 'Pull From SWM',
						value: 'pullFrom',
						action: 'Pull a shared knowledge asset into working memory',
					},
					{
						name: 'Share Draft',
						value: 'shareDraft',
						action: 'Share a draft to shared working memory',
					},
					{
						name: 'Write Quads',
						value: 'writeQuads',
						action: 'Write rdf quads to a working memory draft',
					},
				],
				default: 'inspectAsset',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['graphQuery'] } },
				options: [
					{ name: 'Execute Query', value: 'executeQuery', action: 'Execute a SPARQL query' },
				],
				default: 'executeQuery',
			},
			contextGraphProperty({
				resource: ['agentMemory', 'lifecycle', 'graphQuery'],
				operation: [
					'stageFinding',
					'recallMemory',
					'shareToTeam',
					'createDraft',
					'writeQuads',
					'finalizeDraft',
					'shareDraft',
					'pullFrom',
					'discardDraft',
					'inspectAsset',
					'executeQuery',
				],
			}),
			kaNameProperty,
			{
				displayName: 'Topic',
				name: 'topic',
				type: 'string',
				default: '',
				required: true,
				description: 'Short entity or topic name for the finding',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Summary',
				name: 'summary',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				required: true,
				description: 'The claim or finding to stage in Working Memory',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Source URL',
				name: 'sourceUrl',
				type: 'string',
				default: '',
				description: 'Optional source URL used for schema:citation and PROV-O provenance',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Entity URI',
				name: 'entityUri',
				type: 'string',
				default: '',
				description:
					'Optional IRI for the finding subject. Leave empty to derive a stable URN from the topic.',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Claims',
				name: 'claims',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				default: {},
				description: 'Optional key-value claims to attach as schema:PropertyValue nodes',
				options: [
					{
						displayName: 'Claim',
						name: 'claim',
						values: [
							{ displayName: 'Key', name: 'key', type: 'string', default: '' },
							{ displayName: 'Value', name: 'value', type: 'string', default: '' },
						],
					},
				],
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Seal After Write',
				name: 'sealAfterWrite',
				type: 'boolean',
				default: true,
				description:
					'Whether to finalize the Working Memory draft after writing. Keep this on for Curator approval workflows so a merkle root exists.',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Update Mode',
				name: 'updateMode',
				type: 'options',
				options: [
					{
						name: 'Fail If Shared',
						value: 'fail_if_shared',
						description: 'Refuse to update an already shared asset; safest for autonomous agents',
					},
					{
						name: 'Pull and Update',
						value: 'pull_and_update',
						description: 'Pull the shared asset into a new Working Memory draft before writing',
					},
				],
				default: 'fail_if_shared',
				description: 'How to handle an existing shared Knowledge Asset',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['stageFinding'] } },
			},
			{
				displayName: 'Query',
				name: 'query',
				type: 'string',
				default: '',
				required: true,
				description: 'Free-text or entity query for DKG memory recall',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['recallMemory'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				default: 50,
				typeOptions: { minValue: 1, maxValue: 100 },
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['recallMemory'] } },
			},
			{
				displayName: 'Memory Scope',
				name: 'memoryScope',
				type: 'options',
				options: [
					{ name: 'Working + Shared', value: 'wm_swm' },
					{ name: 'Shared Only', value: 'swm' },
					{ name: 'Working Only', value: 'wm' },
				],
				default: 'wm_swm',
				description: 'Memory layers to search',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['recallMemory'] } },
			},
			{
				displayName: 'Simplify',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description: 'Whether to return a compact, agent-readable result with provenance',
				displayOptions: { show: { resource: ['agentMemory'], operation: ['recallMemory'] } },
			},
			confirmShareProperty,
			...approvalProperties,
			{
				displayName: 'Quads',
				name: 'quads',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				default: {},
				description: 'RDF quads to write to the Working Memory draft',
				options: [
					{
						displayName: 'Quad',
						name: 'quad',
						values: [
							{ displayName: 'Subject', name: 'subject', type: 'string', default: '' },
							{ displayName: 'Predicate', name: 'predicate', type: 'string', default: '' },
							{ displayName: 'Object', name: 'object', type: 'string', default: '' },
						],
					},
				],
				displayOptions: { show: { resource: ['lifecycle'], operation: ['writeQuads'] } },
			},
			{
				displayName: 'Layer',
				name: 'layer',
				type: 'options',
				options: [
					{ name: 'Shared Working Memory', value: 'swm' },
					{ name: 'Verifiable Memory (Round 2)', value: 'vm' },
				],
				default: 'swm',
				description: 'Source layer to pull into a new Working Memory draft',
				displayOptions: { show: { resource: ['lifecycle'], operation: ['pullFrom'] } },
			},
			{
				displayName: 'On Conflict',
				name: 'onConflict',
				type: 'options',
				options: [
					{ name: 'Reject', value: 'reject' },
					{ name: 'Replace', value: 'replace' },
				],
				default: 'reject',
				description: 'How to handle an existing Working Memory draft',
				displayOptions: { show: { resource: ['lifecycle'], operation: ['pullFrom'] } },
			},
			{
				displayName: 'Job ID',
				name: 'jobId',
				type: 'string',
				default: '',
				required: true,
				description: 'Share job ID returned by a share or share-async operation',
				displayOptions: { show: { resource: ['lifecycle'], operation: ['jobStatus'] } },
			},
			{
				displayName: 'View',
				name: 'view',
				type: 'options',
				options: [
					{ name: 'Working Memory', value: 'working-memory' },
					{ name: 'Shared Working Memory', value: 'shared-working-memory' },
				],
				default: 'working-memory',
				description: 'DKG memory layer to query',
				displayOptions: { show: { resource: ['graphQuery'], operation: ['executeQuery'] } },
			},
			{
				displayName: 'Include Shared Memory',
				name: 'includeSharedMemory',
				type: 'boolean',
				default: true,
				description: 'Whether to merge Shared Working Memory into a Working Memory query',
				displayOptions: { show: { resource: ['graphQuery'], operation: ['executeQuery'] } },
			},
			{
				displayName: 'Agent Address',
				name: 'agentAddress',
				type: 'string',
				default: '',
				description:
					'Optional agent address for Working Memory queries. Defaults to the credential identity.',
				displayOptions: { show: { resource: ['graphQuery'], operation: ['executeQuery'] } },
			},
			{
				displayName: 'SPARQL',
				name: 'sparql',
				type: 'string',
				typeOptions: { rows: 8 },
				default: 'SELECT ?s ?p ?o WHERE { ?s ?p ?o } LIMIT 25',
				required: true,
				description: 'Read-only SPARQL query. Use the view selector to scope the layer.',
				displayOptions: { show: { resource: ['graphQuery'], operation: ['executeQuery'] } },
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = (await this.getCredentials('originTrailDkgApi')) as {
			baseUrl?: string;
			defaultContextGraphId?: string;
		};
		const baseUrl = (credentials.baseUrl ?? 'http://127.0.0.1:9200').replace(/\/+$/, '');
		const defaultContextGraphId = credentials.defaultContextGraphId ?? '';
		const client = await createClient(this, baseUrl);

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = stringParam(this, 'resource', itemIndex, 'agentMemory');
				const operation = stringParam(this, 'operation', itemIndex, 'stageFinding');
				const contextGraphId =
					stringParam(this, 'contextGraphId', itemIndex, '').trim() ||
					defaultContextGraphId.trim();

				if (!contextGraphId && !(resource === 'lifecycle' && operation === 'jobStatus')) {
					throw new NodeOperationError(
						this.getNode(),
						'Context Graph ID is required. Set it on the node or in the credential defaults.',
						{ itemIndex },
					);
				}

				let result: IDataObject;
				if (resource === 'agentMemory' && operation === 'stageFinding') {
					result = await runStage(this, client, itemIndex, contextGraphId);
				} else if (resource === 'agentMemory' && operation === 'recallMemory') {
					result = await runRecall(this, client, itemIndex, contextGraphId);
				} else if (resource === 'agentMemory' && operation === 'shareToTeam') {
					result = await runShare(this, client, itemIndex, contextGraphId);
				} else if (resource === 'lifecycle') {
					result = await runLifecycle(this, client, itemIndex, contextGraphId, operation);
				} else if (resource === 'graphQuery' && operation === 'executeQuery') {
					result = await runQuery(this, client, itemIndex, contextGraphId);
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported resource/operation: ${resource}/${operation}`,
						{ itemIndex },
					);
				}

				returnData.push({ json: result, pairedItem: { item: itemIndex } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: errorMessage(error) },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				if (error instanceof DkgApiError) {
					throw new NodeOperationError(this.getNode(), error.message, {
						itemIndex,
						description: `DKG request failed${error.status ? ` (HTTP ${error.status})` : ''}${
							error.code ? `: ${error.code}` : ''
						}`,
					});
				}
				throw new NodeOperationError(this.getNode(), errorMessage(error), { itemIndex });
			}
		}

		return [returnData];
	}
}

async function runStage(
	ctx: IExecuteFunctions,
	client: DkgClient,
	itemIndex: number,
	contextGraphId: string,
): Promise<IDataObject> {
	const topic = stringParam(ctx, 'topic', itemIndex, '').trim();
	const summary = stringParam(ctx, 'summary', itemIndex, '').trim();
	if (!topic) {
		throw new NodeOperationError(ctx.getNode(), 'Topic is required for Stage Finding.', {
			itemIndex,
		});
	}
	if (!summary) {
		throw new NodeOperationError(ctx.getNode(), 'Summary is required for Stage Finding.', {
			itemIndex,
		});
	}

	const requestedName = stringParam(ctx, 'kaName', itemIndex, '').trim();
	const kaName = slugifyKaName(requestedName || topic);
	const updateMode = stringParam(
		ctx,
		'updateMode',
		itemIndex,
		'fail_if_shared',
	) as StageUpdateMode;
	const identity = await client.identity();
	const descriptor = await client.inspect(contextGraphId, kaName, identity.agentAddress);
	const state = classifyAsset(descriptor);
	const plan = planStage(state, updateMode);
	if (plan.action === 'reject') {
		throw new NodeOperationError(ctx.getNode(), plan.reason, { itemIndex });
	}
	if (plan.action === 'create') {
		await client.create(contextGraphId, kaName);
	}
	if (plan.action === 'pull_from' && plan.layer) {
		await client.pullFrom({
			contextGraphId,
			name: kaName,
			layer: plan.layer,
			onConflict: 'reject',
		});
	}

	const claimsParam = ctx.getNodeParameter('claims', itemIndex, {}) as {
		claim?: Array<{ key?: string; value?: string }>;
	};
	const claims: Record<string, string> = {};
	for (const entry of claimsParam.claim ?? []) {
		if (entry.key) claims[entry.key] = String(entry.value ?? '');
	}
	const quads = buildFindingQuads({
		topic,
		summary,
		sourceUrl: stringParam(ctx, 'sourceUrl', itemIndex, '').trim() || undefined,
		entityUri: stringParam(ctx, 'entityUri', itemIndex, '').trim() || undefined,
		claims,
		author: identity.agentAddress,
	});
	await client.write(contextGraphId, kaName, quads);

	const sealed = booleanParam(ctx, 'sealAfterWrite', itemIndex, true);
	const finalize = sealed
		? ((await client.finalize(contextGraphId, kaName)) as Record<string, unknown>)
		: undefined;
	const provenance = buildProvenance({
		contextGraphId,
		kaName,
		memoryLayer: 'working-memory',
		author: identity.agentAddress ?? null,
		assertionUri: finalize ? String(finalize.assertionUri ?? '') || null : null,
		merkleRoot: finalize ? String(finalize.merkleRoot ?? '') || null : null,
	});

	return {
		summary: `Staged ${quads.length} quads in Working Memory${sealed ? ' and sealed the draft' : ''}.`,
		provenance: provenance as unknown as IDataObject,
		data: {
			quads: quads.length,
			sealed,
			finalize: (finalize ?? null) as IDataObject | null,
		},
	};
}

async function runRecall(
	ctx: IExecuteFunctions,
	client: DkgClient,
	itemIndex: number,
	contextGraphId: string,
): Promise<IDataObject> {
	const query = stringParam(ctx, 'query', itemIndex, '').trim();
	if (!query) {
		throw new NodeOperationError(ctx.getNode(), 'Query is required for Recall Memory.', {
			itemIndex,
		});
	}
	const limit = numberParam(ctx, 'limit', itemIndex, 50);
	const scope = stringParam(ctx, 'memoryScope', itemIndex, 'wm_swm');
	const simplify = booleanParam(ctx, 'simplify', itemIndex, true);
	const identity: Identity = await client.identity();
	let hits: IDataObject[] = [];
	let rawResponse: unknown = null;
	let retrievalMode = 'sparql-lexical-fallback';

	if (scope === 'wm_swm') {
		let usedMemorySearch = false;
		try {
			const response = await client.memorySearch(query, limit);
			const record = isRecord(response) ? response : {};
			if (Array.isArray(record.hits)) {
				hits = record.hits as IDataObject[];
				rawResponse = response;
				retrievalMode = 'dkg-memory-search';
				usedMemorySearch = true;
			}
		} catch {
			// The route is optional; fall through to the SPARQL lexical fallback.
		}
		if (!usedMemorySearch) {
			const response = await client.query({
				contextGraphId,
				view: 'working-memory',
				sparql: buildKeywordQuery(query, limit),
				agentAddress: identity.agentAddress,
				includeSharedMemory: true,
			});
			rawResponse = response;
			hits = extractBindings(response);
		}
	} else {
		const view = scope === 'swm' ? 'shared-working-memory' : 'working-memory';
		const response = await client.query({
			contextGraphId,
			view,
			sparql: buildKeywordQuery(query, limit),
			agentAddress: identity.agentAddress,
		});
		rawResponse = response;
		hits = extractBindings(response);
	}

	const data: IDataObject = simplify ? { hits } : { hits, raw: asJson(rawResponse) };

	return {
		summary: `Recalled ${hits.length} memory hit${hits.length === 1 ? '' : 's'}.`,
		provenance: buildProvenance({
			contextGraphId,
			memoryLayer: scope === 'swm' ? 'shared-working-memory' : 'working-memory',
			retrievalMode,
			author: identity.agentAddress ?? null,
		}) as unknown as IDataObject,
		data,
	};
}

const SHARE_MAX_ATTEMPTS = 3;
const SHARE_MAX_POLLS = 15;
const SHARE_POLL_INTERVAL_MS = 1_000;
const SHARE_RETRY_BASE_MS = 2_000;

function makeShareResult(
	ctx: IExecuteFunctions,
	contextGraphId: string,
	kaName: string,
	itemIndex: number,
	handoffPending: boolean,
	summary: string,
	jobId?: string,
	recoveryStatusUrl?: string,
): IDataObject {
	return {
		summary,
		provenance: buildProvenance({
			contextGraphId,
			kaName,
			memoryLayer: 'shared-working-memory',
			swmShared: true,
			handoffPending,
		}) as unknown as IDataObject,
		data: {
			outcome: handoffPending ? 'handoff_pending' : 'shared',
			jobId: jobId ?? null,
			recoveryStatusUrl: recoveryStatusUrl ?? null,
			approvalNonce: stringParam(ctx, 'approvalNonce', itemIndex, '') || null,
			approvedBy: stringParam(ctx, 'approvedBy', itemIndex, '') || null,
			approvedAt: stringParam(ctx, 'approvedAt', itemIndex, '') || null,
		},
	};
}

function shareJobResult(
	ctx: IExecuteFunctions,
	contextGraphId: string,
	kaName: string,
	itemIndex: number,
	job: ShareJobOutcome,
): IDataObject {
	if (job.kind === 'succeeded') {
		return makeShareResult(
			ctx,
			contextGraphId,
			kaName,
			itemIndex,
			false,
			job.message,
			job.jobId,
			job.recoveryStatusUrl,
		);
	}
	if (job.kind === 'repair_pending') {
		return makeShareResult(
			ctx,
			contextGraphId,
			kaName,
			itemIndex,
			true,
			job.message,
			job.jobId,
			job.recoveryStatusUrl,
		);
	}
	if (job.kind === 'failed' || job.kind === 'signer_unavailable' || job.kind === 'unknown') {
		throw new NodeOperationError(ctx.getNode(), job.message, {
			itemIndex,
			description: job.jobId ? `Share job ${job.jobId}` : job.recoveryStatusUrl,
		});
	}
	throw new NodeOperationError(
		ctx.getNode(),
		`${job.message}${job.jobId ? ` Job: ${job.jobId}.` : ''} Do not resend; inspect the job.`,
		{ itemIndex, description: job.recoveryStatusUrl },
	);
}

async function waitForShareJob(
	ctx: IExecuteFunctions,
	client: DkgClient,
	jobId: string | undefined,
	recoveryStatusUrl: string | undefined,
	itemIndex: number,
): Promise<ShareJobOutcome | null> {
	if (!jobId) return null;

	let last: ShareJobOutcome = {
		kind: 'pending',
		message: 'Share job is still running. Poll it; do not resend.',
		jobId,
		recoveryStatusUrl,
	};

	for (let poll = 0; poll < SHARE_MAX_POLLS; poll++) {
		try {
			last = classifyShareJob(await client.shareJob(jobId));
		} catch (error) {
			if (error instanceof DkgApiError && error.status === 404) return last;
			throw new NodeOperationError(
				ctx.getNode(),
				`Could not read share job ${jobId}: ${errorMessage(error)}`,
				{ itemIndex, description: recoveryStatusUrl },
			);
		}
		if (last.kind !== 'pending') return last;
		await sleep(SHARE_POLL_INTERVAL_MS);
	}
	return last;
}

async function tryReconcileShare(
	client: DkgClient,
): Promise<{ jobId?: string; recoveryStatusUrl?: string } | null> {
	try {
		const response = await client.reconcileShares();
		const candidates = Array.isArray(response) ? response : [response];
		for (const candidate of candidates) {
			const job = classifyShareJob(candidate);
			if (job.jobId) {
				return { jobId: job.jobId, recoveryStatusUrl: job.recoveryStatusUrl };
			}
		}
	} catch {
		// Best effort. If reconciliation is unavailable, the caller gets an explicit inspect-only error.
	}
	return null;
}

export async function runShare(
	ctx: IExecuteFunctions,
	client: DkgClient,
	itemIndex: number,
	contextGraphId: string,
): Promise<IDataObject> {
	const requestedName = stringParam(ctx, 'kaName', itemIndex, '').trim();
	if (!requestedName) {
		throw new NodeOperationError(ctx.getNode(), 'Knowledge Asset Name is required to share.', {
			itemIndex,
		});
	}
	const kaName = slugifyKaName(requestedName);
	if (!booleanParam(ctx, 'confirmCuratorShare', itemIndex, false)) {
		throw new NodeOperationError(
			ctx.getNode(),
			'Confirm Curator Share must be true. Share is a Curator-authority operation and fails closed.',
			{ itemIndex },
		);
	}

	for (let attempt = 1; attempt <= SHARE_MAX_ATTEMPTS; attempt++) {
		let outcome: ReturnType<typeof classifyShareResponse>;
		try {
			const response = await client.share(contextGraphId, kaName);
			outcome = classifyShareResponse(200, response);
		} catch (error) {
			if (error instanceof DkgApiError) {
				outcome = classifyShareResponse(error.status ?? 0, error.body);
			} else {
				const reconciled = await tryReconcileShare(client);
				if (!reconciled?.jobId) {
					throw new NodeOperationError(
						ctx.getNode(),
						`Share outcome is unknown: ${errorMessage(error)}. Inspect the Knowledge Asset and its job; do not resend blindly.`,
						{ itemIndex },
					);
				}
				const job = await waitForShareJob(
					ctx,
					client,
					reconciled.jobId,
					reconciled.recoveryStatusUrl,
					itemIndex,
				);
				if (job) return shareJobResult(ctx, contextGraphId, kaName, itemIndex, job);
				throw new NodeOperationError(
					ctx.getNode(),
					'Share outcome is owned by a recovery job that is still running. Do not resend; inspect the job.',
					{ itemIndex, description: reconciled.recoveryStatusUrl },
				);
			}
		}

		if (outcome.kind === 'shared' || outcome.kind === 'shared_handoff_pending') {
			return makeShareResult(
				ctx,
				contextGraphId,
				kaName,
				itemIndex,
				outcome.kind === 'shared_handoff_pending',
				outcome.message,
				outcome.jobId,
				outcome.recoveryStatusUrl,
			);
		}

		if (outcome.kind === 'existing_job' || outcome.kind === 'recovery_pending') {
			const job = await waitForShareJob(
				ctx,
				client,
				outcome.jobId,
				outcome.recoveryStatusUrl,
				itemIndex,
			);
			if (job) return shareJobResult(ctx, contextGraphId, kaName, itemIndex, job);
			throw new NodeOperationError(
				ctx.getNode(),
				`${outcome.message} No job ID was returned; inspect the Knowledge Asset.`,
				{ itemIndex, description: outcome.recoveryStatusUrl },
			);
		}

		if (outcome.kind === 'post_commit_repair') {
			if (outcome.jobId) {
				const job = await waitForShareJob(
					ctx,
					client,
					outcome.jobId,
					outcome.recoveryStatusUrl,
					itemIndex,
				);
				if (job) return shareJobResult(ctx, contextGraphId, kaName, itemIndex, job);
			}
			return makeShareResult(
				ctx,
				contextGraphId,
				kaName,
				itemIndex,
				true,
				outcome.message,
				outcome.jobId,
				outcome.recoveryStatusUrl,
			);
		}

		if (outcome.kind === 'retry_same_asset' && attempt < SHARE_MAX_ATTEMPTS) {
			await sleep(SHARE_RETRY_BASE_MS * attempt);
			continue;
		}

		throw new NodeOperationError(ctx.getNode(), outcome.message, {
			itemIndex,
			description:
				[outcome.jobId ? `Job ${outcome.jobId}` : '', outcome.recoveryStatusUrl ?? '']
					.filter(Boolean)
					.join(' · ') || undefined,
		});
	}

	throw new NodeOperationError(
		ctx.getNode(),
		'Share retry budget exhausted. Inspect the Knowledge Asset and job; do not create a replacement.',
		{ itemIndex },
	);
}

async function runLifecycle(
	ctx: IExecuteFunctions,
	client: DkgClient,
	itemIndex: number,
	contextGraphId: string,
	operation: string,
): Promise<IDataObject> {
	if (operation === 'jobStatus') {
		const jobId = stringParam(ctx, 'jobId', itemIndex, '').trim();
		if (!jobId) {
			throw new NodeOperationError(ctx.getNode(), 'Job ID is required.', { itemIndex });
		}
		const response = await client.shareJob(jobId);
		return { summary: `Share job ${jobId} inspected.`, data: asJson(response) };
	}

	const requestedName = stringParam(ctx, 'kaName', itemIndex, '').trim();
	if (!requestedName) {
		throw new NodeOperationError(ctx.getNode(), 'Knowledge Asset Name is required.', {
			itemIndex,
		});
	}
	const kaName = slugifyKaName(requestedName);

	switch (operation) {
		case 'createDraft': {
			const response = await client.create(contextGraphId, kaName);
			return { summary: `Created Working Memory draft ${kaName}.`, data: asJson(response) };
		}
		case 'writeQuads': {
			const quadParam = ctx.getNodeParameter('quads', itemIndex, {}) as {
				quad?: Array<{ subject?: string; predicate?: string; object?: string }>;
			};
			const raw = (quadParam.quad ?? []).map((quad) => ({
				subject: String(quad.subject ?? ''),
				predicate: String(quad.predicate ?? ''),
				object: String(quad.object ?? ''),
			}));
			if (raw.length === 0) {
				throw new NodeOperationError(ctx.getNode(), 'At least one quad is required.', {
					itemIndex,
				});
			}
			if (!raw.every(isQuad)) {
				throw new NodeOperationError(
					ctx.getNode(),
					'Each quad needs a non-empty subject, predicate and object.',
					{ itemIndex },
				);
			}
			const response = await client.write(contextGraphId, kaName, raw as Quad[]);
			return { summary: `Wrote ${raw.length} quads to ${kaName}.`, data: asJson(response) };
		}
		case 'finalizeDraft': {
			const response = await client.finalize(contextGraphId, kaName);
			return { summary: `Finalized ${kaName}.`, data: asJson(response) };
		}
		case 'shareDraft':
			return runShare(ctx, client, itemIndex, contextGraphId);
		case 'pullFrom': {
			const layer = stringParam(ctx, 'layer', itemIndex, 'swm') === 'vm' ? 'vm' : 'swm';
			const onConflict =
				stringParam(ctx, 'onConflict', itemIndex, 'reject') === 'replace' ? 'replace' : 'reject';
			const response = await client.pullFrom({
				contextGraphId,
				name: kaName,
				layer,
				onConflict,
			});
			return {
				summary: `Pulled ${kaName} from ${layer} into Working Memory.`,
				data: asJson(response),
			};
		}
		case 'discardDraft': {
			const response = await client.discard(contextGraphId, kaName);
			return { summary: `Discarded Working Memory draft ${kaName}.`, data: asJson(response) };
		}
		case 'inspectAsset': {
			const identity = await client.identity();
			const response = await client.inspect(contextGraphId, kaName, identity.agentAddress);
			return {
				summary: response
					? `Inspected ${kaName}.`
					: `Knowledge Asset ${kaName} was not found.`,
				data: { descriptor: response as unknown as IDataObject | null },
			};
		}
		default:
			throw new NodeOperationError(
				ctx.getNode(),
				`Unsupported lifecycle operation: ${operation}`,
				{ itemIndex },
			);
	}
}

async function runQuery(
	ctx: IExecuteFunctions,
	client: DkgClient,
	itemIndex: number,
	contextGraphId: string,
): Promise<IDataObject> {
	const sparql = stringParam(ctx, 'sparql', itemIndex, '').trim();
	if (!sparql) {
		throw new NodeOperationError(ctx.getNode(), 'SPARQL is required.', { itemIndex });
	}
	const identity = await client.identity();
	const requestedAgent = stringParam(ctx, 'agentAddress', itemIndex, '').trim();
	const view =
		stringParam(ctx, 'view', itemIndex, 'working-memory') === 'shared-working-memory'
			? 'shared-working-memory'
			: 'working-memory';
	const response = await client.query({
		contextGraphId,
		view,
		sparql,
		agentAddress: requestedAgent || identity.agentAddress,
		includeSharedMemory:
			view === 'working-memory' ? booleanParam(ctx, 'includeSharedMemory', itemIndex, true) : undefined,
	});
	return {
		summary: 'Query executed.',
		data: {
			bindings: extractBindings(response),
			raw: asJson(response),
		},
	};
}
