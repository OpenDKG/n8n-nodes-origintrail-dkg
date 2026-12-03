import { describe, expect, it } from 'vitest';
import { classifyAsset, planStage } from '../nodes/OriginTrailDkg/lib/state-machine';

describe('classifyAsset', () => {
	it('treats a missing descriptor as missing', () => {
		expect(classifyAsset(null)).toBe('missing');
	});

	it('classifies open drafts', () => {
		expect(classifyAsset({ state: 'created', memoryLayer: 'WM' })).toBe('draft');
		expect(classifyAsset({ status: 'draft-open', memoryLayer: 'WM' })).toBe('draft');
	});

	it('classifies sealed drafts', () => {
		expect(classifyAsset({ state: 'created', status: 'wm-sealed', memoryLayer: 'WM' })).toBe(
			'sealed',
		);
		expect(classifyAsset({ state: 'finalized', memoryLayer: 'WM' })).toBe('sealed');
	});

	it('classifies shared and published assets', () => {
		expect(classifyAsset({ state: 'promoted', memoryLayer: 'SWM' })).toBe('shared');
		expect(classifyAsset({ state: 'published', memoryLayer: 'VM' })).toBe('published');
	});

	it('classifies discarded and unknown states', () => {
		expect(classifyAsset({ state: 'discarded' })).toBe('discarded');
		expect(classifyAsset({ state: 'mystery' })).toBe('unknown');
	});
});

describe('planStage', () => {
	it('creates a draft when missing or discarded', () => {
		expect(planStage('missing', 'fail_if_shared').action).toBe('create');
		expect(planStage('discarded', 'fail_if_shared').action).toBe('create');
	});

	it('writes to an open draft', () => {
		expect(planStage('draft', 'fail_if_shared').action).toBe('write');
	});

	it('refuses to append to a sealed draft', () => {
		const plan = planStage('sealed', 'fail_if_shared');
		expect(plan.action).toBe('reject');
		expect(plan.reason).toContain('sealed');
	});

	it('pulls a shared asset when update mode allows it', () => {
		const plan = planStage('shared', 'pull_and_update');
		expect(plan.action).toBe('pull_from');
		expect(plan.layer).toBe('swm');
	});

	it('fails closed for a shared asset by default', () => {
		expect(planStage('shared', 'fail_if_shared').action).toBe('reject');
	});

	it('refuses published assets without any VM write', () => {
		const plan = planStage('published', 'pull_and_update');
		expect(plan.action).toBe('reject');
		expect(plan.reason).toContain('Verifiable Memory');
	});
});
