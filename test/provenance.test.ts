import { describe, expect, it } from 'vitest';
import { buildProvenance } from '../nodes/OriginTrailDkg/lib/provenance';

describe('buildProvenance', () => {
	it('defaults to a private Working Memory envelope', () => {
		const provenance = buildProvenance({ contextGraphId: 'cg-1', kaName: 'finding-1' });
		expect(provenance.memoryLayer).toBe('working-memory');
		expect(provenance.trustLevel).toBe('self-attested');
		expect(provenance.trustWeight).toBe(1);
		expect(provenance.ual).toBeNull();
		expect(provenance.round2PromotionReady).toBe(true);
	});

	it('marks shared memory as peer-shared with a higher weight', () => {
		const provenance = buildProvenance({
			contextGraphId: 'cg-1',
			kaName: 'finding-1',
			memoryLayer: 'shared-working-memory',
			swmShared: true,
		});
		expect(provenance.trustLevel).toBe('peer-shared');
		expect(provenance.trustWeight).toBe(1.15);
		expect(provenance.swmShared).toBe(true);
		expect(provenance.swmRetentionNotice).toContain('TTL');
	});

	it('keeps a pending handoff visible', () => {
		const provenance = buildProvenance({
			contextGraphId: 'cg-1',
			kaName: 'finding-1',
			memoryLayer: 'shared-working-memory',
			handoffPending: true,
		});
		expect(provenance.handoffPending).toBe(true);
	});
});
