import { writable, derived } from 'svelte/store';
import type { HAState, AreaGroup } from '$lib/types/ha';

export const areas = writable<AreaGroup[]>([]);
export const unassigned = writable<HAState[]>([]);
export const states = writable<Map<string, HAState>>(new Map());
export const histories = writable<Map<string, any[]>>(new Map());
export const busy = writable<Set<string>>(new Set());
export const loading = writable(true);
export const loadingHistory = writable(false);
export const connectionStatus = writable<'connected' | 'disconnected' | 'reconnecting'>('connected');

export function updateState(state: HAState) {
	states.update((s) => {
		s.set(state.entity_id, state);
		return new Map(s);
	});
}

export function addBusy(entityId: string) {
	busy.update((b) => {
		b.add(entityId);
		return new Set(b);
	});
}

export function removeBusy(entityId: string) {
	busy.update((b) => {
		b.delete(entityId);
		return new Set(b);
	});
}

export function getEntity(entityId: string): HAState | null {
	let result: HAState | null = null;
	states.subscribe((s) => {
		result = s.get(entityId) ?? null;
	})();
	return result;
}
