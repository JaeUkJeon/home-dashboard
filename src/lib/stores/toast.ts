import { writable } from 'svelte/store';

export type Toast = {
	id: string;
	message: string;
	type: 'success' | 'error' | 'info';
	duration?: number;
};

export const toasts = writable<Toast[]>([]);

let idCounter = 0;

export function showToast(message: string, type: Toast['type'] = 'info', duration = 3000) {
	const id = `toast-${idCounter++}`;
	const toast: Toast = { id, message, type, duration };

	toasts.update((t) => [...t, toast]);

	if (duration > 0) {
		setTimeout(() => {
			removeToast(id);
		}, duration);
	}

	return id;
}

export function removeToast(id: string) {
	toasts.update((t) => t.filter((toast) => toast.id !== id));
}
