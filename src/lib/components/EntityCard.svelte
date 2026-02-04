<script lang="ts">
	import type { HAState } from '$lib/types/ha';

	export let entity: HAState;
	export let isBusy = false;
	export let onToggle: (entity: HAState) => void;
	export let onClick: (entity: HAState) => void;

	function domainOf(entityId: string) {
		return entityId.split('.')[0] ?? '';
	}

	function isOnLike(domain: string, state: string) {
		if (domain === 'lock') return state === 'locked';
		if (domain === 'cover') return state === 'open';
		if (domain === 'media_player') return state === 'playing' || state === 'on';
		return state === 'on';
	}

	function displayName(entity: HAState) {
		return entity.attributes?.friendly_name || entity.entity_id;
	}

	function toggleSpec(entity: HAState) {
		const domain = domainOf(entity.entity_id);

		if (['light', 'switch', 'input_boolean', 'fan'].includes(domain)) {
			return { domain, service: 'toggle', data: { entity_id: entity.entity_id } };
		}

		if (domain === 'lock') {
			const service = entity.state === 'locked' ? 'unlock' : 'lock';
			return { domain: 'lock', service, data: { entity_id: entity.entity_id } };
		}

		if (domain === 'cover') {
			// Check if current_position is available (for blinds)
			const position = entity.attributes?.current_position;

			if (position !== undefined) {
				// Position-based: if > 50, close it; otherwise open it
				const service = position > 50 ? 'close_cover' : 'open_cover';
				return { domain: 'cover', service, data: { entity_id: entity.entity_id } };
			} else {
				// State-based: for simple curtains
				const service = entity.state === 'open' ? 'close_cover' : 'open_cover';
				return { domain: 'cover', service, data: { entity_id: entity.entity_id } };
			}
		}

		if (domain === 'media_player') {
			const service = entity.state === 'playing' || entity.state === 'on' ? 'media_pause' : 'media_play';
			return { domain: 'media_player', service, data: { entity_id: entity.entity_id } };
		}

		return null;
	}

	function formatState(entity: HAState) {
		const domain = domainOf(entity.entity_id);
		const state = entity.state;

		if (domain === 'sensor' || domain === 'number') {
			const val = parseFloat(state);
			if (!isNaN(val)) {
				return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
			}
		}
		return state;
	}

	$: dom = domainOf(entity.entity_id);
	$: onLike = isOnLike(dom, entity.state);
	$: spec = toggleSpec(entity);
	$: canToggle = spec !== null;
</script>

<div
	class="group relative rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
	on:click={() => onClick(entity)}
	role="button"
	tabindex="0"
	on:keydown={(e) => e.key === 'Enter' && onClick(entity)}
>
	<div class="flex items-start justify-between gap-3">
		<div class="min-w-0">
			<div class="truncate text-base font-bold text-zinc-900 dark:text-zinc-100">
				{displayName(entity)}
			</div>
			<div class="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">
				{entity.entity_id}
			</div>
		</div>

		{#if canToggle}
			<span
				class="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-200"
			>
				{entity.state}
			</span>
		{/if}
	</div>

	<div class="mt-4 flex items-center justify-between gap-3">
		<div class="flex-1 text-sm text-zinc-600 dark:text-zinc-300">
			{#if dom === 'sensor' || dom === 'number'}
				<div class="flex flex-col gap-2">
					<div class="flex items-baseline gap-1">
						<span class="text-3xl font-black text-zinc-900 dark:text-zinc-100">
							{formatState(entity)}
						</span>
						{#if entity.attributes.unit_of_measurement}
							<span class="text-sm font-medium text-zinc-500"
								>{entity.attributes.unit_of_measurement}</span
							>
						{/if}
					</div>
				</div>
			{:else if dom === 'binary_sensor'}
				<div class="flex flex-col">
					<span
						class={[
							'text-2xl font-extrabold',
							onLike
								? 'text-emerald-600 dark:text-emerald-400'
								: 'text-zinc-400 dark:text-zinc-500'
						].join(' ')}
					>
						{onLike
							? entity.attributes.device_class === 'motion'
								? '감지됨'
								: 'ON'
							: entity.attributes.device_class === 'motion'
								? '평온'
								: 'OFF'}
					</span>
				</div>
			{:else if dom === 'lock'}
				{onLike ? '잠김' : '열림'}
			{:else if dom === 'cover'}
				{onLike ? '열림' : '닫힘'}
			{:else if dom === 'media_player'}
				{onLike ? '재생 중' : '정지'}
			{:else}
				{onLike ? 'ON' : 'OFF'}
			{/if}
		</div>

		{#if canToggle}
			<button
				class={[
					'rounded-xl px-4 py-2 text-sm font-semibold transition',
					'focus:outline-none focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-zinc-100/10',
					onLike
						? 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
						: 'bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400',
					isBusy ? 'cursor-not-allowed opacity-70' : ''
				]
					.filter(Boolean)
					.join(' ')}
				disabled={isBusy}
				on:click|stopPropagation={() => onToggle(entity)}
			>
				{#if isBusy}
					처리 중...
				{:else if dom === 'cover'}
					{onLike ? '닫기' : '열기'}
				{:else if dom === 'media_player'}
					{onLike ? '일시정지' : '재생'}
				{:else}
					{onLike ? '끄기' : '켜기'}
				{/if}
			</button>
		{/if}
	</div>
</div>
