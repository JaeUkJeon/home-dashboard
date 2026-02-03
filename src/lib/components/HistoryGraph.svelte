<script lang="ts">
    export let history: { last_changed: string, state: string }[] = [];
    export let color = "#3b82f6"; // Default blue
    export let unit = "";

    $: numericHistory = history
        .map(h => ({
            time: new Date(h.last_changed).getTime(),
            value: parseFloat(h.state)
        }))
        .filter(h => !isNaN(h.value));

    $: minX = Math.min(...numericHistory.map(h => h.time));
    $: maxX = Math.max(...numericHistory.map(h => h.time));
    $: minY = Math.min(...numericHistory.map(h => h.value));
    $: maxY = Math.max(...numericHistory.map(h => h.value));

    $: rangeX = maxX - minX;
    $: rangeY = maxY - minY || 1;

    // UI Layout constants
    const width = 400;
    const height = 150;
    const paddingLeft = 50;
    const paddingRight = 10;
    const paddingTop = 20;
    const paddingBottom = 30;

    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    $: points = numericHistory.map(h => {
        const x = rangeX === 0 ? paddingLeft : ((h.time - minX) / rangeX) * chartWidth + paddingLeft;
        const y = chartHeight - (((h.value - minY) / rangeY) * chartHeight) + paddingTop;
        return `${x},${y}`;
    }).join(' ');

    $: yLabels = [maxY, (maxY + minY) / 2, minY].map(val => ({
        label: val.toLocaleString(undefined, { maximumFractionDigits: 1 }),
        y: chartHeight - (((val - minY) / rangeY) * chartHeight) + paddingTop
    }));

    $: xLabels = [
        { label: new Date(minX).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), x: paddingLeft },
        { label: new Date(maxX).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), x: paddingLeft + chartWidth }
    ];
</script>

{#if numericHistory.length > 1}
    <svg viewBox="0 0 {width} {height}" class="w-full h-full font-sans select-none">
        <!-- Grid lines -->
        {#each yLabels as {y}}
            <line
                x1={paddingLeft} y1={y} x2={width - paddingRight} y2={y}
                stroke="currentColor" stroke-dasharray="2,2" class="text-zinc-200 dark:text-zinc-700"
            />
        {/each}

        <!-- Y Axis Labels -->
        {#each yLabels as {label, y}}
            <text
                x={paddingLeft - 8} y={y}
                text-anchor="end" alignment-baseline="middle"
                class="fill-zinc-400 dark:fill-zinc-500 text-[10px] font-medium"
            >
                {label}{unit}
            </text>
        {/each}

        <!-- X Axis Labels -->
        {#each xLabels as {label, x}, i}
            <text
                {x} y={height - 10}
                text-anchor={i === 0 ? "start" : "end"}
                class="fill-zinc-400 dark:fill-zinc-500 text-[10px] font-medium"
            >
                {label}
            </text>
        {/each}

        <!-- Data line -->
        <polyline
            fill="none"
            stroke={color}
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            points={points}
            class="drop-shadow-sm"
        />
    </svg>
{:else}
    <div class="flex h-full w-full items-center justify-center text-xs text-zinc-400">
        데이터가 부족합니다.
    </div>
{/if}
