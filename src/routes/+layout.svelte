<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
    import { initTheme } from '$lib/stores/theme';
    import { onMount } from "svelte";

    onMount(() => initTheme());

	let { children } = $props();
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>
{@render children()}
