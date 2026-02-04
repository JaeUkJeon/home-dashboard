<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { theme } from '$lib/stores/theme';
	import DetailModal from '$lib/components/DetailModal.svelte';
	import EntityCard from '$lib/components/EntityCard.svelte';
	import Toast from '$lib/components/Toast.svelte';
	import ConnectionStatus from '$lib/components/ConnectionStatus.svelte';
	import { showToast } from '$lib/stores/toast';
	import { connectionStatus } from '$lib/stores/dashboard';
	import { ReconnectingEventSource } from '$lib/utils/eventSource';
	import type { HAState, AreaGroup, AreasResponse, HistoryDataPoint } from '$lib/types/ha';

	function toggleTheme() {
		theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
	}

	let loading = true;
	let areas: AreaGroup[] = [];
	let unassigned: HAState[] = [];

	let states = new Map<string, HAState>();
	let histories = new Map<string, HistoryDataPoint[]>();
	let loadingHistory = false;

	let selectedEntity: HAState | null = null;
	let showModal = false;

	let es: ReconnectingEventSource | null = null;
	let busy = new Set<string>();

	function domainOf(entityId: string) {
		return entityId.split('.')[0] ?? '';
	}

	async function toggleEntity(entity: HAState) {
		const id = entity.entity_id;
		if (busy.has(id)) return;

		busy.add(id);
		busy = new Set(busy);

		const dom = domainOf(id);
		if (['light', 'switch', 'input_boolean', 'fan'].includes(dom)) {
			const nextState = entity.state === 'on' ? 'off' : 'on';
			states.set(id, { ...entity, state: nextState });
			states = new Map(states);
		}

		try {
			const spec = {
				domain: dom,
				service: 'toggle',
				data: { entity_id: id }
			};

			if (dom === 'lock') {
				spec.service = entity.state === 'locked' ? 'unlock' : 'lock';
			}

			const res = await fetch('/api/ha/call-service', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(spec)
			});

			if (!res.ok) {
				throw new Error('Failed to call service');
			}
		} catch (err) {
			console.error('Failed to call service', err);
			showToast('기기 제어 실패', 'error');
			await loadAreas();
		} finally {
			busy.delete(id);
			busy = new Set(busy);
		}
	}

	function mergeState(s: HAState) {
		states.set(s.entity_id, s);
		states = new Map(states);

		if (selectedEntity?.entity_id === s.entity_id) {
			selectedEntity = s;
		}
	}

	function idsToSubscribe(resp: AreasResponse) {
		const ids: string[] = [];
		for (const a of resp.areas) for (const e of a.entities) ids.push(e.entity_id);
		for (const e of resp.unassigned) ids.push(e.entity_id);

		return Array.from(new Set(ids));
	}

	async function loadAreas() {
		loading = true;
		try {
			const res = await fetch('/api/ha/areas');
			if (res.status === 401) {
				window.location.href = '/login';
				return;
			}
			const raw: AreasResponse = await res.json();

			const data = {
				areas: raw.areas.map((a) => {
					return {
						name: a.name,
						entities: a.entities.filter((e) => {
							const domain = domainOf(e.entity_id);
							return [
								'light',
								'switch',
								'input_boolean',
								'fan',
								'binary_sensor',
								'sensor',
								'number',
								'cover',
								'media_player'
							].includes(domain);
						})
					};
				}),
				unassigned: raw.unassigned.filter((e) => {
					const domain = domainOf(e.entity_id);
					return [
						'light',
						'switch',
						'input_boolean',
						'fan',
						'binary_sensor',
						'sensor',
						'number',
						'cover',
						'media_player'
					].includes(domain);
				})
			};

			areas = data.areas;
			unassigned = data.unassigned;

			states = new Map();
			for (const a of areas) for (const e of a.entities) states.set(e.entity_id, e);
			for (const e of unassigned) states.set(e.entity_id, e);

			loading = false;

			const ids = idsToSubscribe(data);
			startSse(ids);
		} catch (err) {
			console.error('Failed to load areas', err);
			showToast('데이터 로드 실패', 'error');
			loading = false;
		}
	}

	async function loadHistory(entityId: string) {
		loadingHistory = true;
		try {
			const res = await fetch(`/api/ha/history?entity_id=${entityId}`);
			if (res.ok) {
				const data = await res.json();
				if (Array.isArray(data) && data[0]) {
					histories.set(entityId, data[0]);
					histories = new Map(histories);
				}
			}
		} catch (err) {
			console.error('Failed to load history for', entityId, err);
			showToast('히스토리 로드 실패', 'error');
		} finally {
			loadingHistory = false;
		}
	}

	function openModal(entity: HAState) {
		selectedEntity = entity;
		showModal = true;
		const dom = domainOf(entity.entity_id);
		if (dom === 'sensor' || dom === 'number') {
			loadHistory(entity.entity_id);
		}
	}

	function closeModal() {
		showModal = false;
		selectedEntity = null;
	}

	function startSse(entityIds: string[]) {
		es?.close();

		const q = encodeURIComponent(entityIds.join(','));
		es = new ReconnectingEventSource(`/api/ha/stream?entities=${q}`);

		es.onStatusChange = (status) => {
			connectionStatus.set(status);
		};

		es.addEventListener('state_changed', (ev) => {
			try {
				const msg = JSON.parse((ev as MessageEvent).data);
				console.log('SSE received:', msg);
				const s = msg.state as HAState | null;
				if (!s) {
					console.warn('No state in message:', msg);
					return;
				}
				mergeState(s);

				busy.delete(s.entity_id);
				busy = new Set(busy);
			} catch (err) {
				console.error('Failed to process SSE message:', err, ev);
			}
		});

		es.addEventListener('ready', (ev) => {
			console.log('SSE ready:', ev);
		});
	}

	function getEntity(entityId: string): HAState | null {
		return states.get(entityId) ?? null;
	}

	async function logout() {
		await fetch('/api/auth/logout', { method: 'POST' });
		window.location.href = '/login';
	}

	onMount(async () => {
		await loadAreas();
	});

	onDestroy(() => {
		es?.close();
	});
</script>

<main class="mx-auto max-w-5xl p-6">
	<header class="mb-6 flex items-center justify-between">
		<h1 class="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">Home</h1>

		<div class="flex items-center gap-2">
			<a
				href="/3d"
				class="flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
					/>
				</svg>
				3D View
			</a>

			<button
				on:click={toggleTheme}
				class="rounded-xl border border-zinc-300 bg-white p-2 text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
				aria-label="Toggle dark mode"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-5 w-5"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M12 3a9 9 0 106.364 15.364A9 9 0 0112 3z"
					/>
				</svg>
			</button>

			<button
				on:click={logout}
				class="flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-4 w-4"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1m0-10V5"
					/>
				</svg>
				로그아웃
			</button>
		</div>
	</header>

	{#if loading}
		<p class="text-sm text-zinc-500 dark:text-zinc-400">loading...</p>
	{:else}
		<div class="space-y-10">
			{#each areas as area (area.name)}
				<section>
					<div class="mb-3 flex items-end justify-between">
						<h2 class="text-lg font-extrabold text-zinc-900 dark:text-zinc-100">
							{area.name}
						</h2>
						<div class="text-xs text-zinc-500 dark:text-zinc-400">
							{area.entities.length} devices
						</div>
					</div>

					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{#each area.entities as e (e.entity_id)}
							{@const s = states.get(e.entity_id) ?? e}
							{@const isBusy = busy.has(s.entity_id)}

							<EntityCard
								entity={s}
								isBusy={isBusy}
								onToggle={toggleEntity}
								onClick={openModal}
							/>
						{/each}
					</div>
				</section>
			{/each}

			{#if unassigned.length > 0}
				<section>
					<div class="mb-3 flex items-end justify-between">
						<h2 class="text-lg font-extrabold text-zinc-900 dark:text-zinc-100">미분류</h2>
						<div class="text-xs text-zinc-500 dark:text-zinc-400">
							{unassigned.length} devices
						</div>
					</div>

					<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{#each unassigned as e (e.entity_id)}
							{@const s = states.get(e.entity_id) ?? e}
							{@const isBusy = busy.has(s.entity_id)}

							<EntityCard
								entity={s}
								isBusy={isBusy}
								onToggle={toggleEntity}
								onClick={openModal}
							/>
						{/each}
					</div>
				</section>
			{/if}
		</div>
	{/if}
</main>

<DetailModal
	show={showModal}
	entity={selectedEntity}
	history={selectedEntity ? histories.get(selectedEntity.entity_id) ?? [] : []}
	{loadingHistory}
	on:close={closeModal}
/>

<Toast />
<ConnectionStatus />
