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
		record.subject.length > 0 &&
		record.predicate.length > 0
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

export function buildKeywordQuery(text: string, limit: number): string {
	const safeLimit = Math.max(1, Math.min(Math.trunc(limit), 100));
	const escaped = escapeSparqlString(text);
	return `SELECT ?s ?p ?o WHERE { ?s ?p ?o . FILTER(CONTAINS(LCASE(STR(?o)), LCASE("${escaped}"))) } LIMIT ${safeLimit}`;
}
