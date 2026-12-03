import type { AssetDescriptor } from './types';

export type LifecycleState =
	| 'missing'
	| 'draft'
	| 'sealed'
	| 'shared'
	| 'published'
	| 'discarded'
	| 'unknown';

export type StageUpdateMode = 'fail_if_shared' | 'pull_and_update';

export interface StagePlan {
	action: 'create' | 'write' | 'pull_from' | 'reject';
	layer?: 'swm' | 'vm';
	reason: string;
}

export function classifyAsset(descriptor: AssetDescriptor | null): LifecycleState {
	if (!descriptor) return 'missing';

	const raw = [descriptor.state, descriptor.status, descriptor.memoryLayer]
		.filter((value): value is string => typeof value === 'string' && value.length > 0)
		.join(' ')
		.toLowerCase();

	if (raw.includes('discard')) return 'discarded';
	if (raw.includes('publish') || raw.includes('verifiable') || raw.includes('vm')) {
		return 'published';
	}
	if (raw.includes('promot') || raw.includes('shar') || raw.includes('swm')) {
		return 'shared';
	}
	if (raw.includes('seal') || raw.includes('final')) return 'sealed';
	if (raw.includes('created') || raw.includes('draft') || raw.includes('wm')) return 'draft';
	return 'unknown';
}

export function planStage(state: LifecycleState, mode: StageUpdateMode): StagePlan {
	switch (state) {
		case 'missing':
		case 'discarded':
			return { action: 'create', reason: 'No draft exists; create a new Working Memory draft.' };
		case 'draft':
			return { action: 'write', reason: 'An open Working Memory draft exists; append quads.' };
		case 'sealed':
			return {
				action: 'reject',
				reason:
					'The Knowledge Asset is sealed but not shared. Discard and recreate it, or share it and pull a new draft; do not append to a sealed draft.',
			};
		case 'shared':
			if (mode === 'pull_and_update') {
				return {
					action: 'pull_from',
					layer: 'swm',
					reason: 'The asset is shared; pull it into a new Working Memory draft before updating.',
				};
			}
			return {
				action: 'reject',
				reason:
					'The Knowledge Asset is already shared. Set update mode to "pull_and_update" or use a new Knowledge Asset name.',
			};
		case 'published':
			return {
				action: 'reject',
				reason:
					'The Knowledge Asset is published in Verifiable Memory. This Round-1 node does not write VM; use a new asset or wait for the Round 2 release.',
			};
		default:
			return {
				action: 'reject',
				reason: 'The Knowledge Asset lifecycle state is unknown. Inspect it before writing.',
			};
	}
}
