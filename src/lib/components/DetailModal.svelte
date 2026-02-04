<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import HistoryGraph from './HistoryGraph.svelte';
    import type { HAState, HistoryDataPoint } from '$lib/types/ha';

    export let show = false;
    export let entity: HAState | null = null;
    export let history: HistoryDataPoint[] = [];
    export let loadingHistory = false;

    const dispatch = createEventDispatcher();

    function close() {
        dispatch('close');
    }

    function domainOf(entityId: string) {
        return entityId.split('.')[0] ?? '';
    }

    async function callService(domain: string, service: string, data: any = {}) {
        try {
            const res = await fetch('/api/ha/call-service', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain, service, data })
            });
            if (!res.ok) throw new Error('Failed to call service');
        } catch (err) {
            console.error('Failed to call service:', err);
        }
    }

    async function turnOn() {
        if (!entity) return;
        await callService(domainOf(entity.entity_id), 'turn_on', { entity_id: entity.entity_id });
    }

    async function turnOff() {
        if (!entity) return;
        await callService(domainOf(entity.entity_id), 'turn_off', { entity_id: entity.entity_id });
    }

    async function mediaPlay() {
        if (!entity) return;
        await callService('media_player', 'media_play', { entity_id: entity.entity_id });
    }

    async function mediaPause() {
        if (!entity) return;
        await callService('media_player', 'media_pause', { entity_id: entity.entity_id });
    }

    async function mediaStop() {
        if (!entity) return;
        await callService('media_player', 'media_stop', { entity_id: entity.entity_id });
    }

    async function volumeUp() {
        if (!entity) return;
        await callService('media_player', 'volume_up', { entity_id: entity.entity_id });
    }

    async function volumeDown() {
        if (!entity) return;
        await callService('media_player', 'volume_down', { entity_id: entity.entity_id });
    }

    async function volumeMute() {
        if (!entity) return;
        const isMuted = entity.attributes?.is_volume_muted;
        await callService('media_player', 'volume_mute', {
            entity_id: entity.entity_id,
            is_volume_muted: !isMuted
        });
    }

    async function selectSource(source: string) {
        if (!entity) return;
        await callService('media_player', 'select_source', {
            entity_id: entity.entity_id,
            source
        });
    }

    function formatState(entity: HAState | null) {
        if (!entity) return '';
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

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === 'Escape') close();
    }
</script>

{#if show && entity}
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" on:click={close} on:keydown={handleKeydown} role="button" tabindex="0">
        <div class="w-full max-w-lg overflow-hidden bg-white rounded-2xl shadow-xl dark:bg-zinc-900" on:click|stopPropagation>
            <div class="p-6">
                <div class="flex items-start justify-between">
                    <div>
                        <h2 class="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                            {entity.attributes?.friendly_name || entity.entity_id}
                        </h2>
                        <p class="text-sm text-zinc-500 dark:text-zinc-400">{entity.entity_id}</p>
                    </div>
                    <button class="p-2 text-zinc-400 transition hover:text-zinc-600 dark:hover:text-zinc-200" on:click={close}>
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div class="mt-8 flex flex-col items-center">
                    <div class="flex items-baseline gap-1">
                        <span class="text-5xl font-black text-zinc-900 dark:text-zinc-100">
                            {formatState(entity)}
                        </span>
                        {#if entity.attributes?.unit_of_measurement}
                            <span class="text-xl font-medium text-zinc-500">{entity.attributes.unit_of_measurement}</span>
                        {/if}
                    </div>
                </div>

                <!-- Media Player Controls -->
                {#if domainOf(entity.entity_id) === 'media_player'}
                    <div class="mt-6 space-y-4">
                        <!-- Power Controls -->
                        <div class="flex gap-2">
                            <button
                                on:click={turnOn}
                                class="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500"
                            >
                                전원 켜기
                            </button>
                            <button
                                on:click={turnOff}
                                class="flex-1 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                            >
                                전원 끄기
                            </button>
                        </div>

                        <!-- Playback Controls -->
                        <div class="flex gap-2">
                            <button
                                on:click={mediaPlay}
                                class="flex-1 rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                                ▶ 재생
                            </button>
                            <button
                                on:click={mediaPause}
                                class="flex-1 rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                                ⏸ 일시정지
                            </button>
                            <button
                                on:click={mediaStop}
                                class="flex-1 rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                                ⏹ 정지
                            </button>
                        </div>

                        <!-- Volume Controls -->
                        <div class="flex gap-2">
                            <button
                                on:click={volumeDown}
                                class="flex-1 rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                                🔉 볼륨 -
                            </button>
                            <button
                                on:click={volumeMute}
                                class="flex-1 rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                                {entity.attributes?.is_volume_muted ? '🔊 음소거 해제' : '🔇 음소거'}
                            </button>
                            <button
                                on:click={volumeUp}
                                class="flex-1 rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                                🔊 볼륨 +
                            </button>
                        </div>

                        <!-- Source Selection -->
                        {#if entity.attributes?.source_list && entity.attributes.source_list.length > 0}
                            <div>
                                <label class="mb-2 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                                    입력 소스 선택
                                </label>
                                <select
                                    value={entity.attributes?.source}
                                    on:change={(e) => selectSource(e.currentTarget.value)}
                                    class="w-full rounded-xl border-2 border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:focus:border-zinc-100"
                                >
                                    {#each entity.attributes.source_list as source}
                                        <option value={source}>{source}</option>
                                    {/each}
                                </select>
                            </div>
                        {/if}

                        <!-- Now Playing Info -->
                        {#if entity.attributes?.media_title || entity.attributes?.media_artist}
                            <div class="rounded-xl bg-zinc-100 p-4 dark:bg-zinc-800">
                                <div class="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                    재생 중
                                </div>
                                {#if entity.attributes?.media_title}
                                    <div class="mt-1 font-semibold text-zinc-900 dark:text-zinc-100">
                                        {entity.attributes.media_title}
                                    </div>
                                {/if}
                                {#if entity.attributes?.media_artist}
                                    <div class="text-sm text-zinc-600 dark:text-zinc-400">
                                        {entity.attributes.media_artist}
                                    </div>
                                {/if}
                            </div>
                        {/if}
                    </div>
                {/if}

                <div class="mt-10">
                    <h3 class="mb-4 text-sm font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">최근 24시간 변화 추이</h3>
                    <div class="h-32 w-full rounded-xl bg-zinc-50 dark:bg-zinc-800/50 flex items-center justify-center p-4">
                        {#if loadingHistory}
                            <div class="text-sm text-zinc-400">데이터를 불러오는 중...</div>
                        {:else if history && history.length > 0}
                            <HistoryGraph {history} unit={entity.attributes?.unit_of_measurement || ""} />
                        {:else}
                            <div class="text-sm text-zinc-400">최근 데이터가 없습니다.</div>
                        {/if}
                    </div>
                </div>
            </div>

            <div class="border-t border-zinc-100 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-800/30">
                <div class="grid grid-cols-2 gap-4">
                    {#each Object.entries(entity.attributes || {}).filter(([k]) => !['friendly_name', 'unit_of_measurement', 'icon'].includes(k)) as [key, value]}
                        <div>
                            <div class="text-[10px] font-bold uppercase tracking-wider text-zinc-400">{key}</div>
                            <div class="truncate text-sm font-medium text-zinc-700 dark:text-zinc-300">{value}</div>
                        </div>
                    {/each}
                </div>
            </div>
        </div>
    </div>
{/if}
