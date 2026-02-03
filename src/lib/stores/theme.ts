import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export type Theme = 'light' | 'dark';

function getInitialTheme(): Theme {
	if (!browser) return 'light';

	const saved = localStorage.getItem('theme');
	if (saved === 'light' || saved === 'dark') {
		return saved;
	}

	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const theme = writable<Theme>(getInitialTheme());

function applyTheme(t: Theme) {
	if (!browser) return;
	document.documentElement.classList.toggle('dark', t === 'dark');
}

export function initTheme() {
	if (!browser) return;
	const t = getInitialTheme();
	theme.set(t);
	applyTheme(t);
}

if (browser) {
	// Apply theme immediately on initialization
	applyTheme(getInitialTheme());

	theme.subscribe((t) => {
		localStorage.setItem('theme', t);
		applyTheme(t);
	});
}
