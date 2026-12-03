import type { Quad } from './types';

const SCHEMA = 'https://schema.org/';
const PROV = 'http://www.w3.org/ns/prov#';
const DCTERMS = 'http://purl.org/dc/terms/';

export interface FindingInput {
	topic: string;
	summary: string;
	sourceUrl?: string;
	claims?: Record<string, string>;
	author?: string;
	entityUri?: string;
	createdAt?: string;
}

export function validateIri(value: string): boolean {
	const trimmed = value.trim();
	if (trimmed.length === 0 || trimmed.length > 2048) return false;
	if (!/^(https?:\/\/|urn:)/i.test(trimmed)) return false;
	return !/[\s<>"{}|\\^`]/.test(trimmed);
}

export function literal(value: string): string {
	return JSON.stringify(value);
}

export function slugifyKaName(value: string): string {
	const slug = value
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 200);
	return slug.length > 0 ? slug : 'finding';
}

export function isQuad(value: unknown): value is Quad {
	if (typeof value !== 'object' || value === null) return false;
	const record = value as Record<string, unknown>;
	return (
		typeof record.subject === 'string' &&
		typeof record.predicate === 'string' &&
		typeof record.object === 'string' &&
		record.subject.trim().length > 0 &&
		record.predicate.trim().length > 0 &&
		record.object.trim().length > 0
	);
}

export function buildFindingQuads(input: FindingInput): Quad[] {
	const topic = input.topic.trim();
	const summary = input.summary.trim();
	if (!topic) throw new Error('Topic is required');
	if (!summary) throw new Error('Summary is required');

	const subject =
		input.entityUri && validateIri(input.entityUri)
			? input.entityUri
			: `urn:dkg:entity:${slugifyKaName(topic)}`;

	const quads: Quad[] = [
		{ subject, predicate: `${SCHEMA}name`, object: literal(topic) },
		{ subject, predicate: `${SCHEMA}description`, object: literal(summary) },
		{
			subject,
			predicate: `${DCTERMS}created`,
			object: literal(input.createdAt ?? new Date().toISOString()),
		},
	];

	if (input.sourceUrl) {
		quads.push({ subject, predicate: `${SCHEMA}citation`, object: literal(input.sourceUrl) });
		quads.push({
			subject,
			predicate: `${PROV}wasDerivedFrom`,
			object: literal(input.sourceUrl),
		});
	}

	if (input.author) {
		quads.push({ subject, predicate: `${SCHEMA}author`, object: literal(input.author) });
	}

	for (const [key, value] of Object.entries(input.claims ?? {})) {
		const claimNode = `urn:dkg:claim:${slugifyKaName(topic)}:${slugifyKaName(key)}`;
		quads.push({
			subject,
			predicate: `${SCHEMA}additionalProperty`,
			object: claimNode,
		});
		quads.push({
			subject: claimNode,
			predicate: `${SCHEMA}propertyID`,
			object: literal(key),
		});
		quads.push({
			subject: claimNode,
			predicate: `${SCHEMA}value`,
			object: literal(String(value)),
		});
	}

	return quads;
}

export function escapeSparqlString(value: string): string {
	return value
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"')
		.replace(/\n/g, '\\n')
		.replace(/\r/g, '\\r')
		.replace(/\t/g, '\\t');
}

const KEYWORD_STOPWORDS = new Set([
	'a',
	'an',
	'and',
	'are',
	'as',
	'at',
	'be',
	'by',
	'did',
	'do',
	'does',
	'for',
	'from',
	'had',
	'has',
	'have',
	'in',
	'is',
	'it',
	'its',
	'my',
	'of',
	'on',
	'or',
	'our',
	'that',
	'the',
	'this',
	'to',
	'was',
	'were',
	'what',
	'when',
	'where',
	'which',
	'who',
	'why',
	'with',
	'your',
]);

export function buildKeywordQuery(text: string, limit: number): string {
	const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 100));
	const tokens = Array.from(
		new Set(
			text
				.toLowerCase()
				.split(/[^\p{L}\p{N}]+/u)
				.filter((token) => token.length >= 2 && !KEYWORD_STOPWORDS.has(token)),
		),
	).slice(0, 8);
	const terms = tokens.length > 0 ? tokens : [text.trim()].filter(Boolean);
	const filters = terms
		.map((term) => `CONTAINS(LCASE(STR(?o)), LCASE("${escapeSparqlString(term)}"))`)
		.join(' || ');
	return `SELECT ?s ?p ?o WHERE { ?s ?p ?o . FILTER(${filters || 'false'}) } LIMIT ${safeLimit}`;
}
