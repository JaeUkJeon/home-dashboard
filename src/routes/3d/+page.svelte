<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { theme } from '$lib/stores/theme';
	import Scene3D from '$lib/components/Scene3D.svelte';
	import DetailModal from '$lib/components/DetailModal.svelte';
	import Toast from '$lib/components/Toast.svelte';
	import ConnectionStatus from '$lib/components/ConnectionStatus.svelte';
	import { showToast } from '$lib/stores/toast';
	import { connectionStatus } from '$lib/stores/dashboard';
	import { ReconnectingEventSource } from '$lib/utils/eventSource';
	import type { HAState, AreasResponse, HistoryDataPoint } from '$lib/types/ha';

	function toggleTheme() {
		theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
	}

	let loading = true;
	let allEntities: HAState[] = [];
	let states = new Map<string, HAState>();
	let histories = new Map<string, HistoryDataPoint[]>();
	let loadingHistory = false;

	let selectedEntity: HAState | null = null;
	let showModal = false;

	let es: ReconnectingEventSource | null = null;
	let busy = new Set<string>();
	let scene3DComponent: Scene3D;
	let editMode = false;
	let showEntitySelector = false;

	function domainOf(entityId: string) {
		return entityId.split('.')[0] ?? '';
	}

	function toggleEditMode() {
		editMode = !editMode;
		if (!editMode) {
			showEntitySelector = false;
		}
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

			if (dom === 'cover') {
				// Check if current_position is available (for blinds)
				const position = entity.attributes?.current_position;

				if (position !== undefined) {
					// Position-based: if > 50, close it; otherwise open it
					spec.service = position > 50 ? 'close_cover' : 'open_cover';
				} else {
					// State-based: for simple curtains
					spec.service = entity.state === 'open' ? 'close_cover' : 'open_cover';
				}
			}

			if (dom === 'media_player') {
				spec.service = entity.state === 'playing' || entity.state === 'on' ? 'media_pause' : 'media_play';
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
			await loadEntities();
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

		// Update allEntities array
		const index = allEntities.findIndex((e) => e.entity_id === s.entity_id);
		if (index !== -1) {
			allEntities[index] = s;
			allEntities = [...allEntities];
		}
	}

	async function loadEntities() {
		loading = true;
		try {
			const res = await fetch('/api/ha/areas');
			if (res.status === 401) {
				window.location.href = '/login';
				return;
			}
			const raw: AreasResponse = await res.json();

			// Flatten all entities
			const entities: HAState[] = [];
			for (const area of raw.areas) {
				entities.push(...area.entities);
			}
			entities.push(...raw.unassigned);

			// Filter to relevant entity types
			allEntities = entities.filter((e) => {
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
			});

			states = new Map();
			for (const e of allEntities) {
				states.set(e.entity_id, e);
			}

			loading = false;

			const ids = allEntities.map((e) => e.entity_id);
			startSse(ids);
		} catch (err) {
			console.error('Failed to load entities', err);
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

	function handleEntityClick(entity: HAState) {
		const domain = domainOf(entity.entity_id);

		// If it's a controllable device, toggle it
		if (['light', 'switch', 'input_boolean', 'fan', 'cover'].includes(domain)) {
			toggleEntity(entity);
		} else {
			// Otherwise, show details modal (including media_player)
			openModal(entity);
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
				const s = msg.state as HAState | null;
				if (!s) return;
				mergeState(s);

				busy.delete(s.entity_id);
				busy = new Set(busy);
			} catch (err) {
				console.error('Failed to process SSE message:', err);
			}
		});
	}

	async function goHome() {
		window.location.href = '/';
	}

	async function logout() {
		await fetch('/api/auth/logout', { method: 'POST' });
		window.location.href = '/login';
	}

	onMount(async () => {
		await loadEntities();
	});

	onDestroy(() => {
		es?.close();
	});

	// Get live entity states
	$: liveEntities = allEntities.map((e) => states.get(e.entity_id) ?? e);
</script>

<div class="flex h-screen flex-col bg-zinc-50 dark:bg-zinc-900">
	<!-- Header -->
	<header class="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950">
		<div class="flex items-center gap-4">
			<button
				on:click={goHome}
				class="rounded-xl border border-zinc-300 bg-white p-2 text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
				aria-label="Go back"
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
						d="M10 19l-7-7m0 0l7-7m-7 7h18"
					/>
				</svg>
			</button>

			<h1 class="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
				3D View
			</h1>
		</div>

		<div class="flex items-center gap-2">
			<button
				on:click={toggleEditMode}
				class={[
					'flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold shadow-sm transition',
					editMode
						? 'border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600 dark:border-emerald-600 dark:bg-emerald-600'
						: 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
				].join(' ')}
				aria-label="Toggle edit mode"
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
						d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
					/>
				</svg>
				{editMode ? '완료' : '편집'}
			</button>

			<button
				on:click={() => scene3DComponent?.toggleGrid()}
				class="flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
				aria-label="Toggle grid"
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
						d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z"
					/>
				</svg>
				Grid
			</button>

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

	<!-- 3D Scene -->
	<main class="relative flex-1 overflow-hidden">
		{#if loading}
			<div class="flex h-full items-center justify-center">
				<p class="text-sm text-zinc-500 dark:text-zinc-400">Loading 3D model...</p>
			</div>
		{:else}
			<Scene3D bind:this={scene3DComponent} entities={liveEntities} onEntityClick={handleEntityClick} editMode={editMode} />

			<!-- Edit Mode Sidebar -->
			{#if editMode}
				<div class="absolute right-0 top-0 h-full w-80 border-l border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
					<div class="flex h-full flex-col">
						<!-- Header -->
						<div class="border-b border-zinc-200 p-4 dark:border-zinc-800">
							<h2 class="text-lg font-bold text-zinc-900 dark:text-zinc-100">마커 관리</h2>
							<p class="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
								엔티티를 선택하고 3D 모델을 클릭하여 배치하세요
							</p>
						</div>

						<!-- Entity List -->
						<div class="flex-1 overflow-y-auto p-4">
							<div class="space-y-2">
								{#each allEntities as entity (entity.entity_id)}
									{@const displayName = entity.attributes?.friendly_name || entity.entity_id}
									{@const hasMarker = scene3DComponent?.hasMarker?.(entity.entity_id) ?? false}

									<button
										class="w-full rounded-lg border border-zinc-200 bg-white p-3 text-left transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
										on:click={() => {
											scene3DComponent?.selectEntityForPlacement(entity);
											showToast(`${displayName} 선택됨. 3D 모델을 클릭하세요`, 'info');
										}}
									>
										<div class="flex items-center justify-between">
											<div class="flex-1 min-w-0">
												<div class="truncate font-medium text-zinc-900 dark:text-zinc-100">
													{displayName}
												</div>
												<div class="truncate text-xs text-zinc-500 dark:text-zinc-400">
													{entity.entity_id}
												</div>
											</div>
											{#if hasMarker}
												<div class="ml-2 shrink-0">
													<svg
														xmlns="http://www.w3.org/2000/svg"
														class="h-5 w-5 text-emerald-600 dark:text-emerald-400"
														fill="currentColor"
														viewBox="0 0 20 20"
													>
														<path
															fill-rule="evenodd"
															d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
															clip-rule="evenodd"
														/>
													</svg>
												</div>
											{/if}
										</div>
									</button>
								{/each}
							</div>
						</div>

						<!-- Footer Actions -->
						<div class="border-t border-zinc-200 p-4 dark:border-zinc-800">
							<button
								class="w-full rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
								on:click={toggleEditMode}
							>
								편집 완료
							</button>
						</div>
					</div>
				</div>
			{/if}
		{/if}
	</main>

	<!-- Info panel -->
	<div class="border-t border-zinc-200 bg-white px-6 py-3 dark:border-zinc-800 dark:bg-zinc-950">
		<div class="flex items-center justify-between text-sm text-zinc-600 dark:text-zinc-400">
			<div>마우스 드래그: 회전 | 휠: 줌 | 우클릭 드래그: 이동</div>
			<div>{allEntities.length}개 기기</div>
		</div>
	</div>
</div>

<DetailModal
	show={showModal}
	entity={selectedEntity}
	history={selectedEntity ? histories.get(selectedEntity.entity_id) ?? [] : []}
	{loadingHistory}
	on:close={closeModal}
/>

<Toast />
<ConnectionStatus />
