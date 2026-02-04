<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import * as THREE from 'three';
	import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
	import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
	import { theme } from '$lib/stores/theme';
	import type { HAState } from '$lib/types/ha';

	export let entities: HAState[] = [];
	export let onEntityClick: (entity: HAState) => void = () => {};
	export let editMode: boolean = false;

	let container: HTMLDivElement;
	let scene: THREE.Scene;
	let camera: THREE.PerspectiveCamera;
	let renderer: THREE.WebGLRenderer;
	let controls: OrbitControls;
	let animationId: number;
	let gridHelper: THREE.GridHelper;

	// Entity markers (3D position -> entity mapping)
	let entityMarkers: Map<string, THREE.Vector3> = new Map();
	let entitiesWithPositions: Array<{ entity: HAState; screenPos: { x: number; y: number } }> = [];
	let hoveredEntityId: string | null = null;
	let showGrid = false;
	let selectedEntityForPlacement: HAState | null = null;
	let raycaster = new THREE.Raycaster();
	let mouse = new THREE.Vector2();
	let markersLoaded = false;

	// Light effects for lights/switches
	let entityLights: Map<string, THREE.PointLight> = new Map();

	function updateSceneColors() {
		const isDark = document.documentElement.classList.contains('dark');
		const bgColor = isDark ? 0x18181b : 0xf5f5f5; // zinc-900 : zinc-100
		const fogColor = isDark ? 0x18181b : 0xf5f5f5;

		if (scene) {
			scene.background = new THREE.Color(bgColor);
			scene.fog = new THREE.Fog(fogColor, 10, 50);
		}
	}

	onMount(async () => {
		initScene();
		await loadMarkers(); // Load saved markers first (await!)
		await loadModel();
		animate();
		markersLoaded = true;
		// Initial light update after everything is loaded
		if (entities.length > 0) {
			updateEntityLights();
		}
	});

	// Watch for entities changes and add sample markers only if no saved markers
	$: if (entities.length > 0 && markersLoaded && entityMarkers.size === 0) {
		console.log('No saved markers, adding sample markers...');
		addSampleMarkers();
	}

	onDestroy(() => {
		if (animationId) {
			cancelAnimationFrame(animationId);
		}
		// Clean up lights
		entityLights.forEach(light => {
			scene?.remove(light);
		});
		entityLights.clear();
		renderer?.dispose();
		controls?.dispose();
	});

	function initScene() {
		// Scene
		scene = new THREE.Scene();
		updateSceneColors();

		// Subscribe to theme changes
		theme.subscribe(() => {
			if (scene) updateSceneColors();
		});

		// Camera - top-down view
		camera = new THREE.PerspectiveCamera(
			60,
			container.clientWidth / container.clientHeight,
			0.1,
			1000
		);
		camera.position.set(0, 20, 0); // Top-down view from above
		camera.lookAt(0, 0, 0);

		// Renderer
		renderer = new THREE.WebGLRenderer({ antialias: true });
		renderer.setSize(container.clientWidth, container.clientHeight);
		renderer.setPixelRatio(window.devicePixelRatio);
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		container.appendChild(renderer.domElement);

		// Controls
		controls = new OrbitControls(camera, renderer.domElement);
		controls.enableDamping = true;
		controls.dampingFactor = 0.05;
		controls.target.set(0, 0, 0); // Look at center
		controls.maxPolarAngle = Math.PI / 2; // Don't go below ground
		controls.minDistance = 5; // Minimum zoom distance
		controls.maxDistance = 50; // Maximum zoom distance

		// Lights - reduced for better contrast with entity lights
		const ambientLight = new THREE.AmbientLight(0xffffff, 0.3); // Reduced from 0.6
		scene.add(ambientLight);

		const directionalLight = new THREE.DirectionalLight(0xffffff, 0.4); // Reduced from 0.8
		directionalLight.position.set(5, 10, 5);
		directionalLight.castShadow = true;
		directionalLight.shadow.camera.near = 0.1;
		directionalLight.shadow.camera.far = 50;
		directionalLight.shadow.camera.left = -10;
		directionalLight.shadow.camera.right = 10;
		directionalLight.shadow.camera.top = 10;
		directionalLight.shadow.camera.bottom = -10;
		scene.add(directionalLight);

		// Grid helper
		gridHelper = new THREE.GridHelper(20, 20, 0xcccccc, 0xeeeeee);
		gridHelper.visible = showGrid;
		scene.add(gridHelper);

		// Handle window resize
		window.addEventListener('resize', handleResize);
	}

	function toggleGrid() {
		showGrid = !showGrid;
		if (gridHelper) {
			gridHelper.visible = showGrid;
		}
	}

	// Export toggle function so parent can call it
	export { toggleGrid };

	// Check if entity has a marker
	export function hasMarker(entityId: string): boolean {
		return entityMarkers.has(entityId);
	}

	// Select entity for placement
	export function selectEntityForPlacement(entity: HAState) {
		selectedEntityForPlacement = entity;
	}

	// Add or update marker
	export function addMarker(entityId: string, position: THREE.Vector3) {
		const newMarkers = new Map(entityMarkers);
		newMarkers.set(entityId, position);
		entityMarkers = newMarkers;
		saveMarkers();
	}

	// Remove marker
	export function removeMarker(entityId: string) {
		const newMarkers = new Map(entityMarkers);
		newMarkers.delete(entityId);
		entityMarkers = newMarkers;
		saveMarkers();
	}

	// Save markers to server
	async function saveMarkers() {
		const markersData: Record<string, [number, number, number]> = {};
		entityMarkers.forEach((pos, id) => {
			markersData[id] = [pos.x, pos.y, pos.z];
		});

		try {
			const res = await fetch('/api/markers', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(markersData)
			});

			if (!res.ok) {
				throw new Error('Failed to save markers');
			}

			console.log('Markers saved to server');
		} catch (e) {
			console.error('Failed to save markers to server:', e);
			// Fallback to localStorage
			localStorage.setItem('3d_markers', JSON.stringify(markersData));
			console.log('Saved to localStorage as fallback');
		}
	}

	// Load markers from server
	async function loadMarkers() {
		try {
			const res = await fetch('/api/markers');
			if (res.ok) {
				const markersData = await res.json();
				const newMarkers = new Map<string, THREE.Vector3>();
				Object.entries(markersData).forEach(([id, pos]) => {
					if (Array.isArray(pos) && pos.length === 3) {
						newMarkers.set(id, new THREE.Vector3(pos[0], pos[1], pos[2]));
					}
				});
				entityMarkers = newMarkers;
				console.log('Loaded markers from server:', entityMarkers.size);
				return;
			}
		} catch (e) {
			console.error('Failed to load markers from server:', e);
		}

		// Fallback to localStorage
		const saved = localStorage.getItem('3d_markers');
		if (saved) {
			try {
				const markersData = JSON.parse(saved);
				const newMarkers = new Map<string, THREE.Vector3>();
				Object.entries(markersData).forEach(([id, pos]) => {
					if (Array.isArray(pos) && pos.length === 3) {
						newMarkers.set(id, new THREE.Vector3(pos[0], pos[1], pos[2]));
					}
				});
				entityMarkers = newMarkers;
				console.log('Loaded markers from localStorage (fallback):', entityMarkers.size);
			} catch (e) {
				console.error('Failed to load markers from localStorage:', e);
			}
		}
	}

	// Handle 3D scene click
	function handleSceneClick(event: MouseEvent) {
		if (!editMode || !selectedEntityForPlacement || !camera || !scene) return;

		// Calculate mouse position in normalized device coordinates
		const rect = container.getBoundingClientRect();
		mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

		// Update raycaster
		raycaster.setFromCamera(mouse, camera);

		// Find intersections with scene objects
		const intersects = raycaster.intersectObjects(scene.children, true);

		if (intersects.length > 0) {
			const point = intersects[0].point;
			addMarker(selectedEntityForPlacement.entity_id, point);
			console.log(`Marker placed for ${selectedEntityForPlacement.entity_id} at`, point);
			selectedEntityForPlacement = null;
		}
	}

	async function loadModel() {
		const loader = new GLTFLoader();

		try {
			const gltf = await loader.loadAsync('/models/home.glb');
			const model = gltf.scene;

			// Center and scale the model
			const box = new THREE.Box3().setFromObject(model);
			const center = box.getCenter(new THREE.Vector3());
			const size = box.getSize(new THREE.Vector3());

			const maxDim = Math.max(size.x, size.y, size.z);
			const scale = 10 / maxDim;

			model.scale.setScalar(scale);
			model.position.sub(center.multiplyScalar(scale));

			// Enable shadows and darken materials for better light contrast
			model.traverse((node) => {
				if (node instanceof THREE.Mesh) {
					node.castShadow = true;
					node.receiveShadow = true;

					// Darken materials to make lights more visible
					if (node.material) {
						const material = Array.isArray(node.material) ? node.material : [node.material];
						material.forEach(mat => {
							if (mat.color) {
								// Reduce color brightness by 40%
								mat.color.multiplyScalar(0.6);
							}
						});
					}
				}
			});

			scene.add(model);
		} catch (error) {
			console.error('Failed to load 3D model:', error);
		}
	}

	function addSampleMarkers() {
		// Example: Add markers at specific 3D positions
		// In production, these would be configured by the user

		// Add markers for first few entities as examples
		if (entities.length > 0) {
			console.log('Adding sample markers for entities:', entities.slice(0, 5).map(e => e.entity_id));

			const newMarkers = new Map(entityMarkers);

			// Place first 5 entities in a circle around center
			entities.slice(0, 5).forEach((entity, index) => {
				const angle = (index / 5) * Math.PI * 2;
				const radius = 3;
				const x = Math.cos(angle) * radius;
				const z = Math.sin(angle) * radius;
				newMarkers.set(entity.entity_id, new THREE.Vector3(x, 1.5, z));
				console.log(`Sample marker set for ${entity.entity_id} at (${x.toFixed(2)}, 1.5, ${z.toFixed(2)})`);
			});

			entityMarkers = newMarkers;

			// Save sample markers to server
			saveMarkers();
		}
	}

	function animate() {
		animationId = requestAnimationFrame(animate);
		controls.update();
		renderer.render(scene, camera);
		updateMarkerPositions();
	}

	function updateMarkerPositions() {
		entitiesWithPositions = entities
			.map((entity) => {
				const pos = entityMarkers.get(entity.entity_id);
				if (!pos) return null;

				const screenPos = worldToScreen(pos);
				if (!screenPos || !screenPos.visible) return null;

				return { entity, screenPos: { x: screenPos.x, y: screenPos.y } };
			})
			.filter((item): item is { entity: HAState; screenPos: { x: number; y: number } } => item !== null);
	}

	function handleResize() {
		if (!container || !camera || !renderer) return;

		camera.aspect = container.clientWidth / container.clientHeight;
		camera.updateProjectionMatrix();
		renderer.setSize(container.clientWidth, container.clientHeight);
	}

	// Convert 3D world position to 2D screen position
	export function worldToScreen(position: THREE.Vector3): { x: number; y: number; visible: boolean } | null {
		if (!camera || !renderer || !container) return null;

		const vector = position.clone();
		vector.project(camera);

		// Check if behind camera
		const inFrontOfCamera = vector.z < 1;

		const widthHalf = container.clientWidth / 2;
		const heightHalf = container.clientHeight / 2;

		const x = vector.x * widthHalf + widthHalf;
		const y = -(vector.y * heightHalf) + heightHalf;

		// Check if within screen bounds
		const onScreen = x >= 0 && x <= container.clientWidth &&
		                 y >= 0 && y <= container.clientHeight;

		return {
			x,
			y,
			visible: inFrontOfCamera && onScreen
		};
	}

	// Reactive statement to update markers when entities change
	$: if (entities.length > 0 && scene) {
		console.log(`Scene3D: ${entities.length} entities loaded`);
		console.log('Entity markers:', Array.from(entityMarkers.keys()));
		console.log('Entity markers positions:', Array.from(entityMarkers.entries()).map(([id, pos]) =>
			`${id}: (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`
		));
		console.log('Visible markers:', entitiesWithPositions.length);

		// Test visibility of first marker
		if (entityMarkers.size > 0) {
			const [firstId, firstPos] = Array.from(entityMarkers.entries())[0];
			const testScreen = worldToScreen(firstPos);
			console.log(`Test first marker ${firstId}:`, testScreen);
		}
	}

	// Update lights based on entity states
	$: if (entities.length > 0 && scene && markersLoaded) {
		updateEntityLights();
	}

	function updateEntityLights() {
		if (!scene) return;

		// Get all light/switch entities with markers
		const lightEntities = entities.filter(e => {
			const domain = e.entity_id.split('.')[0];
			return (domain === 'light' || domain === 'switch') && entityMarkers.has(e.entity_id);
		});

		// Remove lights for entities that no longer exist or are off
		entityLights.forEach((light, entityId) => {
			const entity = entities.find(e => e.entity_id === entityId);
			const shouldRemove = !entity || entity.state !== 'on' || !entityMarkers.has(entityId);

			if (shouldRemove) {
				scene.remove(light);
				entityLights.delete(entityId);
			}
		});

		// Add or update lights for entities that are on
		lightEntities.forEach(entity => {
			if (entity.state !== 'on') return;

			const position = entityMarkers.get(entity.entity_id);
			if (!position) return;

			let light = entityLights.get(entity.entity_id);

			if (!light) {
				// Create new light with warm white color (slightly orange like incandescent bulb)
				light = new THREE.PointLight(0xfff4e6, 5, 20); // Warm white color, higher intensity
				light.castShadow = true;
				light.shadow.mapSize.width = 512;
				light.shadow.mapSize.height = 512;
				scene.add(light);
				entityLights.set(entity.entity_id, light);
			}

			// Update position
			light.position.copy(position);

			// Update color (if RGB light)
			const rgb = entity.attributes?.rgb_color;
			if (rgb && Array.isArray(rgb) && rgb.length === 3) {
				light.color.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
			} else {
				// Warm white (slightly orange) like incandescent bulb - 2700K color temperature
				light.color.setHex(0xfff4e6);
			}

			// Update brightness
			const brightness = entity.attributes?.brightness;
			if (brightness !== undefined) {
				// brightness is 0-255, normalize to stronger intensity
				light.intensity = (brightness / 255) * 8; // Increased from 6 to 8
			} else {
				light.intensity = 6; // Increased from 4 to 6
			}

			// Update range based on brightness
			light.distance = light.intensity * 4;
		});
	}
</script>

<div class="relative h-full w-full" bind:this={container} on:click={handleSceneClick}>
	<!-- Edit mode indicator -->
	{#if editMode && selectedEntityForPlacement}
		<div class="pointer-events-none absolute left-1/2 top-4 z-50 -translate-x-1/2 rounded-lg border border-emerald-500 bg-emerald-500/90 px-4 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur-sm">
			{selectedEntityForPlacement.attributes?.friendly_name || selectedEntityForPlacement.entity_id} 배치 중... 클릭하세요
		</div>
	{/if}
	<!-- Entity markers overlay -->
	{#each entitiesWithPositions as { entity, screenPos } (entity.entity_id)}
		{@const displayName = entity.attributes?.friendly_name || entity.entity_id}
		{@const isHovered = hoveredEntityId === entity.entity_id}
		{@const domain = entity.entity_id.split('.')[0]}

		<div
			class="absolute z-10 -translate-x-1/2 -translate-y-1/2 transform"
			style="left: {screenPos.x}px; top: {screenPos.y}px;"
		>
			<!-- Marker button -->
			<button
				class={[
					'flex h-10 w-10 items-center justify-center rounded-full border-2 border-white shadow-lg backdrop-blur-sm transition hover:scale-110',
					editMode
						? 'bg-red-500/80 text-white hover:bg-red-600/80'
						: 'bg-zinc-900/80 text-white dark:bg-zinc-100/80 dark:text-zinc-900'
				].join(' ')}
				on:click|stopPropagation={() => {
					if (editMode) {
						removeMarker(entity.entity_id);
					} else {
						onEntityClick(entity);
					}
				}}
				on:mouseenter={() => hoveredEntityId = entity.entity_id}
				on:mouseleave={() => hoveredEntityId = null}
			>
				{#if domain === 'cover'}
					{#if entity.state === 'open'}
						<!-- Open curtain icon -->
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-5 w-5"
							fill="currentColor"
							viewBox="0 0 24 24"
						>
							<path d="M3 3h8v18H3V3zm10 0h8v18h-8V3zM5 5v14h4V5H5zm10 0v14h4V5h-4z"/>
						</svg>
					{:else}
						<!-- Closed curtain icon -->
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-5 w-5"
							fill="currentColor"
							viewBox="0 0 24 24"
						>
							<path d="M3 3h18v18H3V3zm2 2v14h14V5H5z"/>
						</svg>
					{/if}
				{:else if domain === 'media_player'}
					{@const deviceClass = entity.attributes?.device_class}
					{#if deviceClass === 'tv'}
						<!-- TV icon -->
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-5 w-5"
							fill="currentColor"
							viewBox="0 0 24 24"
						>
							<path d="M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z"/>
						</svg>
					{:else if deviceClass === 'speaker'}
						<!-- Speaker icon -->
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-5 w-5"
							fill="currentColor"
							viewBox="0 0 24 24"
						>
							<path d="M17 2H7c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-5 2c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm0 16c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
						</svg>
					{:else}
						<!-- Generic media player icon -->
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-5 w-5"
							fill="currentColor"
							viewBox="0 0 24 24"
						>
							<path d="M8 5v14l11-7L8 5z"/>
						</svg>
					{/if}
				{:else if entity.state === 'on'}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-5 w-5"
						fill="currentColor"
						viewBox="0 0 20 20"
					>
						<path
							d="M11 3a1 1 0 10-2 0v1a1 1 0 102 0V3zM15.657 5.757a1 1 0 00-1.414-1.414l-.707.707a1 1 0 001.414 1.414l.707-.707zM18 10a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5.05 6.464A1 1 0 106.464 5.05l-.707-.707a1 1 0 00-1.414 1.414l.707.707zM5 10a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM8 16v-1h4v1a2 2 0 11-4 0zM12 14c.015-.34.208-.646.477-.859a4 4 0 10-4.954 0c.27.213.462.519.476.859h4.002z"
						/>
					</svg>
				{:else}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-5 w-5"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<circle cx="12" cy="12" r="3" stroke-width="2" />
					</svg>
				{/if}
			</button>

			<!-- Tooltip -->
			{#if isHovered}
				<div
					class="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-900 shadow-xl dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
				>
					<div class="font-semibold">{displayName}</div>
					<div class="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
						{entity.entity_id}
					</div>
					{#if entity.state}
						<div class="mt-1 text-xs font-medium">
							<span class={entity.state === 'on' ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'}>
								{entity.state.toUpperCase()}
							</span>
						</div>
					{/if}
					<!-- Arrow -->
					<div class="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border-l border-t border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"></div>
				</div>
			{/if}
		</div>
	{/each}
</div>

<style>
	:global(canvas) {
		display: block;
	}
</style>
