export type MemoryLayer = 'working-memory' | 'shared-working-memory' | 'verifiable-memory';
export type TrustLevel = 'self-attested' | 'peer-shared' | 'verifiable';

export interface ProvenanceInput {
	contextGraphId: string;
	kaName?: string;
	memoryLayer?: MemoryLayer;
	trustLevel?: TrustLevel;
	trustWeight?: number;
	retrievalMode?: string | null;
	author?: string | null;
	assertionUri?: string | null;
	merkleRoot?: string | null;
	swmShared?: boolean;
	handoffPending?: boolean;
	swmRetentionNotice?: string;
}

export interface Provenance {
	contextGraphId: string;
	kaName: string;
	memoryLayer: MemoryLayer;
	trustLevel: TrustLevel;
	trustWeight: number;
	retrievalMode: string | null;
	author: string | null;
	assertionUri: string | null;
	merkleRoot: string | null;
	swmShared: boolean;
	handoffPending: boolean;
	swmRetentionNotice: string;
	ual: null;
	round2PromotionReady: true;
}

export function buildProvenance(input: ProvenanceInput): Provenance {
	const memoryLayer = input.memoryLayer ?? 'working-memory';
	const isShared = memoryLayer === 'shared-working-memory';
	return {
		contextGraphId: input.contextGraphId,
		kaName: input.kaName ?? '',
		memoryLayer,
		trustLevel: input.trustLevel ?? (isShared ? 'peer-shared' : 'self-attested'),
		trustWeight: input.trustWeight ?? (isShared ? 1.15 : 1),
		retrievalMode: input.retrievalMode ?? null,
		author: input.author ?? null,
		assertionUri: input.assertionUri ?? null,
		merkleRoot: input.merkleRoot ?? null,
		swmShared: input.swmShared ?? isShared,
		handoffPending: input.handoffPending ?? false,
		swmRetentionNotice:
			input.swmRetentionNotice ??
			'Shared Working Memory is gossip-replicated and TTL-bounded; publish to Verifiable Memory in Round 2 for durable anchoring.',
		ual: null,
		round2PromotionReady: true,
	};
}
