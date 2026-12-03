import { describe, expect, it } from 'vitest';
import {
	buildFindingQuads,
	buildKeywordQuery,
	escapeSparqlString,
	isQuad,
	slugifyKaName,
	validateIri,
} from '../nodes/OriginTrailDkg/lib/quads';

describe('validateIri', () => {
	it('accepts http, https and urn IRIs', () => {
		expect(validateIri('https://example.org/alice')).toBe(true);
		expect(validateIri('http://example.org/alice')).toBe(true);
		expect(validateIri('urn:dkg:entity:alice')).toBe(true);
	});

	it('rejects relative, spaced and dangerous IRIs', () => {
		expect(validateIri('alice')).toBe(false);
		expect(validateIri('https://example.org/a b')).toBe(false);
		expect(validateIri('https://example.org/<x>')).toBe(false);
		expect(validateIri('javascript:alert(1)')).toBe(false);
	});
});

describe('slugifyKaName', () => {
	it('creates stable lowercase names', () => {
		expect(slugifyKaName('  A Study of DKG v10!  ')).toBe('a-study-of-dkg-v10');
		expect(slugifyKaName('already-good')).toBe('already-good');
	});

	it('never returns an empty name', () => {
		expect(slugifyKaName('!!!')).toBe('finding');
	});
});

describe('buildFindingQuads', () => {
	it('builds schema.org and PROV-O quads', () => {
		const quads = buildFindingQuads({
			topic: 'OriginTrail DKG',
			summary: 'Working Memory is private.',
			sourceUrl: 'https://example.org/paper',
			claims: { layer: 'WM' },
			author: '0xabc',
			createdAt: '2026-12-03T00:00:00.000Z',
		});

		expect(quads.some((quad) => quad.predicate === 'https://schema.org/name')).toBe(true);
		expect(quads.some((quad) => quad.predicate === 'https://schema.org/description')).toBe(true);
		expect(quads.some((quad) => quad.predicate === 'http://purl.org/dc/terms/created')).toBe(
			true,
		);
		expect(quads.some((quad) => quad.predicate === 'http://www.w3.org/ns/prov#wasDerivedFrom')).toBe(
			true,
		);
		expect(quads.some((quad) => quad.predicate === 'https://schema.org/additionalProperty')).toBe(
			true,
		);
		expect(quads.every(isQuad)).toBe(true);
	});

	it('uses a provided entity IRI and rejects invalid ones by falling back', () => {
		const quads = buildFindingQuads({
			topic: 'Topic',
			summary: 'Summary',
			entityUri: 'https://example.org/entity',
		});
		expect(quads[0].subject).toBe('https://example.org/entity');

		const fallback = buildFindingQuads({
			topic: 'Topic',
			summary: 'Summary',
			entityUri: 'not-an-iri',
		});
		expect(fallback[0].subject).toBe('urn:dkg:entity:topic');
	});

	it('escapes quotes and backslashes in literals', () => {
		const quads = buildFindingQuads({
			topic: 'Quote "test"',
			summary: 'Line 1\nLine 2 \\ end',
		});
		const name = quads.find((quad) => quad.predicate === 'https://schema.org/name');
		const description = quads.find(
			(quad) => quad.predicate === 'https://schema.org/description',
		);
		expect(name?.object).toContain('\\"test\\"');
		expect(description?.object).toContain('\\n');
		expect(description?.object).toContain('\\\\');
	});
});

describe('SPARQL helpers', () => {
	it('escapes string literals', () => {
		expect(escapeSparqlString('a "b" \\ c\n')).toBe('a \\"b\\" \\\\ c\\n');
	});

	it('builds a bounded keyword query from tokens', () => {
		const query = buildKeywordQuery('Curator approval', 500);
		expect(query).toContain('CONTAINS');
		expect(query).toContain('LIMIT 100');
		expect(query).toContain('"curator"');
		expect(query).toContain('"approval"');
		expect(query).toContain('||');
	});

	it('drops stopwords and strips punctuation', () => {
		const query = buildKeywordQuery('the "memory" of dkg', 10);
		expect(query).not.toContain('"the"');
		expect(query).not.toContain('"of"');
		expect(query).toContain('"memory"');
		expect(query).toContain('"dkg"');
	});
});

describe('isQuad', () => {
	it('accepts quads with non-empty subject, predicate and object', () => {
		expect(
			isQuad({ subject: 'urn:s', predicate: 'https://schema.org/name', object: '"Atlas"' }),
		).toBe(true);
	});

	it('rejects quads with empty or whitespace-only fields', () => {
		expect(isQuad({ subject: 'urn:s', predicate: 'https://schema.org/name', object: '' })).toBe(
			false,
		);
		expect(isQuad({ subject: 'urn:s', predicate: 'https://schema.org/name', object: '   ' })).toBe(
			false,
		);
		expect(isQuad({ subject: ' ', predicate: 'https://schema.org/name', object: '"x"' })).toBe(
			false,
		);
	});
});
