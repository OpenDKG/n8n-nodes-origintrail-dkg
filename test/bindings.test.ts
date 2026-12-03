import { describe, expect, it } from 'vitest';
import { extractBindings } from '../nodes/OriginTrailDkg/OriginTrailDkg.node';

describe('extractBindings', () => {
	it('keeps flat string cells from the DKG query response', () => {
		const rows = extractBindings({
			result: {
				type: 'bindings',
				bindings: [{ s: 'urn:s', p: 'https://schema.org/description', o: '"hello"' }],
			},
		});
		expect(rows).toEqual([
			{ s: 'urn:s', p: 'https://schema.org/description', o: '"hello"' },
		]);
	});

	it('unwraps SPARQL JSON cell objects', () => {
		const rows = extractBindings({
			results: { bindings: [{ s: { type: 'uri', value: 'urn:s' }, o: { value: 'x' } }] },
		});
		expect(rows).toEqual([{ s: 'urn:s', o: 'x' }]);
	});

	it('returns an empty list for an unexpected shape', () => {
		expect(extractBindings({ foo: 'bar' })).toEqual([]);
		expect(extractBindings(null)).toEqual([]);
	});
});
