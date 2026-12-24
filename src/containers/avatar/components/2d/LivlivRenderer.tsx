'use client';

import { avatar2dManager } from '@/lib/avatar2d/avatar2dManager';
import { setLivlivExpressions } from '@/lib/avatar2d/livlivExpressions';
import type { Live2dConfig } from '@/lib/avatar2d/types';
import type { Avatar2dTransform } from '@/lib/avatar2d/types';
import { AlertCircle, Loader2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

export function LivlivRenderer({
	config,
	onTransformChange,
	interactive = true,
}: {
	config: Live2dConfig;
	onTransformChange?: (transform: Avatar2dTransform) => void;
	interactive?: boolean;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);
	const playerRef = useRef<import('@livliv-dev/player').Player | null>(null);
	const dragRef = useRef({ active: false, startX: 0, startY: 0, x: 0, y: 0 });
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [inputKey, setInputKey] = useState(0);
	const applyConfig = (player: import('@livliv-dev/player').Player) => {
		const activeExpression = config.activeExpressions?.at(-1) ?? config.activeExpression ?? null;
		player.setExpression(activeExpression);
		player.view.x = config.transform.x / 600;
		player.view.y = -config.transform.y / 600;
		player.view.zoom = config.transform.scale;
	};

	useEffect(() => {
		let active = true;
		let resizeObserver: ResizeObserver | undefined;
		let loadSelectedFile: ((event: Event) => void) | undefined;
		let unsubscribeMouth: (() => void) | undefined;
		let unsubscribeFaceTracking: (() => void) | undefined;
		let initialIdle = true;
		const canvas = canvasRef.current;
		if (!canvas) return;
		void (async () => {
			try {
				const [{ Player }, { loadSavedLivlivModel }] = await Promise.all([
					import('@livliv-dev/player'),
					import('@/lib/avatar2d/livlivStorage'),
				]);
				if (!active) return;
				const player = new Player(canvas, {
					maxPixelRatio: 1.5,
					followPointer: interactive ? 'canvas' : false,
					renderWhenHidden: !interactive,
				});
				playerRef.current = player;
				initialIdle = player.idle;
				unsubscribeMouth = avatar2dManager.subscribeMouthParams((mouthOpenY, mouthForm) => {
					player.params.mouthOpen = mouthOpenY;
					player.params.vowel = mouthForm;
				});
				unsubscribeFaceTracking = avatar2dManager.subscribeFaceTracking((frame) => {
					if (frame) {
						player.idle = false;
						Object.assign(player.params, {
							angleX: frame.angleX * 30,
							angleY: frame.angleY * 30,
							angleZ: frame.angleZ * 30,
							eyeLOpen: frame.eyeLOpen,
							eyeROpen: frame.eyeROpen,
							eyeBallX: frame.eyeBallX,
							eyeBallY: frame.eyeBallY,
							browLY: frame.browLY,
							browRY: frame.browRY,
							smile: frame.expressionRecognitionEnabled ? frame.smile : 0,
						});
					} else {
						player.idle = initialIdle;
						Object.assign(player.params, {
							angleX: 0,
							angleY: 0,
							angleZ: 0,
							eyeLOpen: 1,
							eyeROpen: 1,
							eyeBallX: 0,
							eyeBallY: 0,
							browLY: 0,
							browRY: 0,
							smile: 0,
						});
					}
				});
				loadSelectedFile = async (event: Event) => {
					const file = (event as CustomEvent<File>).detail;
					if (!file || !file.name.toLowerCase().endsWith('.livliv')) return;
					setLoading(true);
					setError(null);
					try {
						const model = await player.load(file);
						if (!active) return;
						const availableExpressions = model.expressions.map(({ id, label }) => ({ id, label }));
						setLivlivExpressions(availableExpressions);
						applyConfig(player);
						const { saveLoadedLivlivModel } = await import('@/lib/avatar2d/livlivModel');
						await saveLoadedLivlivModel(file, model.name);
						toast.success(`Modelo LivLiv "${model.name}" listo.`);
					} catch (cause) {
						const message =
							cause instanceof Error ? cause.message : 'No se pudo cargar el modelo LivLiv.';
						setError(message);
						toast.error(message);
					} finally {
						if (active) setLoading(false);
					}
				};
				window.addEventListener('sandy:livliv-load', loadSelectedFile);
				const saved = config.modelFormat === 'livliv' ? await loadSavedLivlivModel() : null;
				if (saved && active) {
					setLoading(true);
					const model = await player.load(saved.blob);
					const availableExpressions = model.expressions.map(({ id, label }) => ({ id, label }));
					setLivlivExpressions(availableExpressions);
					applyConfig(player);
				} else if (config.modelUrl && active)
					setError('No se encontró el archivo .livliv guardado. Vuelve a cargar el modelo.');
				const { takeStagedLivlivFile } = await import('@/lib/avatar2d/livlivModel');
				const staged = interactive ? takeStagedLivlivFile() : null;
				if (staged && active) {
					setLoading(true);
					const model = await player.load(staged);
					const availableExpressions = model.expressions.map(({ id, label }) => ({ id, label }));
					setLivlivExpressions(availableExpressions);
					applyConfig(player);
					const { saveLoadedLivlivModel } = await import('@/lib/avatar2d/livlivModel');
					await saveLoadedLivlivModel(staged, model.name);
					toast.success(`Modelo LivLiv "${model.name}" listo.`);
				}
				resizeObserver = new ResizeObserver(() => player.resize());
				resizeObserver.observe(canvas);
				if (player.model) applyConfig(player);
			} catch (cause) {
				if (active)
					setError(cause instanceof Error ? cause.message : 'No se pudo iniciar el motor LivLiv.');
			} finally {
				if (active) setLoading(false);
			}
		})();
		return () => {
			active = false;
			resizeObserver?.disconnect();
			if (loadSelectedFile) window.removeEventListener('sandy:livliv-load', loadSelectedFile);
			unsubscribeMouth?.();
			unsubscribeFaceTracking?.();
			playerRef.current?.dispose();
			playerRef.current = null;
		};
	}, [config.modelFormat, interactive]);

	const applyTransform = (x: number, y: number, scale: number) => {
		const player = playerRef.current;
		if (!player) return;
		player.view.x = x / 600;
		player.view.y = -y / 600;
		player.view.zoom = scale;
	};

	const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
		if (
			!interactive ||
			event.button !== 0 ||
			event.target !== canvasRef.current ||
			!playerRef.current?.model
		)
			return;
		dragRef.current = {
			active: true,
			startX: event.clientX,
			startY: event.clientY,
			x: config.transform.x,
			y: config.transform.y,
		};
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is optional in embedded browser sources.
		}
	};

	const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
		if (!dragRef.current.active) return;
		const height = containerRef.current?.clientHeight || 600;
		const factor = 600 / height;
		const x = dragRef.current.x + (event.clientX - dragRef.current.startX) * factor;
		const y = dragRef.current.y + (event.clientY - dragRef.current.startY) * factor;
		applyTransform(x, y, config.transform.scale);
	};

	const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
		if (!dragRef.current.active) return;
		dragRef.current.active = false;
		try {
			event.currentTarget.releasePointerCapture(event.pointerId);
		} catch {
			// Pointer capture may already have been released by the browser.
		}
		const height = containerRef.current?.clientHeight || 600;
		const factor = 600 / height;
		const x = dragRef.current.x + (event.clientX - dragRef.current.startX) * factor;
		const y = dragRef.current.y + (event.clientY - dragRef.current.startY) * factor;
		onTransformChange?.({ x, y, scale: config.transform.scale, rotation: 0 });
	};

	useEffect(() => {
		const container = containerRef.current;
		if (!container || !interactive) return;
		const handleWheel = (event: WheelEvent) => {
			if (!playerRef.current?.model) return;
			event.preventDefault();
			event.stopPropagation();
			const scale = Math.min(
				Math.max(config.transform.scale * (event.deltaY < 0 ? 1.08 : 0.92), 0.35),
				4.5,
			);
			applyTransform(config.transform.x, config.transform.y, scale);
			onTransformChange?.({ ...config.transform, scale });
		};
		container.addEventListener('wheel', handleWheel, { passive: false });
		return () => container.removeEventListener('wheel', handleWheel);
	}, [interactive, config.transform, onTransformChange]);

	const loadFile = async (file?: File) => {
		if (!file) return;
		if (!file.name.toLowerCase().endsWith('.livliv')) {
			toast.error('Selecciona un archivo .livliv.');
			return;
		}
		setLoading(true);
		setError(null);
		try {
			const player = playerRef.current;
			if (!player) throw new Error('El reproductor LivLiv todavía no está listo.');
			const model = await player.load(file);
			const availableExpressions = model.expressions.map(({ id, label }) => ({ id, label }));
			setLivlivExpressions(availableExpressions);
			applyConfig(player);
			const { saveLoadedLivlivModel } = await import('@/lib/avatar2d/livlivModel');
			await saveLoadedLivlivModel(file, model.name);
			toast.success(`Modelo LivLiv "${model.name}" listo.`);
		} catch (cause) {
			const message =
				cause instanceof Error ? cause.message : 'No se pudo cargar el modelo LivLiv.';
			setError(message);
			toast.error(message);
		} finally {
			setLoading(false);
			setInputKey((key) => key + 1);
		}
	};

	useEffect(() => {
		const player = playerRef.current;
		if (player) applyConfig(player);
	}, [config.activeExpression, config.activeExpressions]);

	useEffect(() => {
		const player = playerRef.current;
		if (!player) return;
		applyTransform(config.transform.x, config.transform.y, config.transform.scale);
	}, [config.transform]);

	return (
		<div
			ref={containerRef}
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={handlePointerUp}
			onPointerCancel={handlePointerUp}
			className={`absolute inset-0 overflow-hidden ${interactive ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
		>
			<canvas ref={canvasRef} className='absolute inset-0 h-full w-full' />
			{interactive && (
				<input
					key={inputKey}
					type='file'
					accept='.livliv'
					className='hidden'
					id='livliv-model-file'
					onChange={(event) => void loadFile(event.target.files?.[0])}
				/>
			)}
			{loading && (
				<div className='absolute inset-0 z-10 flex items-center justify-center bg-card/60'>
					<Loader2 className='size-7 animate-spin text-primary' />
				</div>
			)}
			{error && !loading && (
				<div className='absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-card/70 text-center'>
					<AlertCircle className='size-6 text-destructive' />
					<p className='max-w-sm text-xs'>{error}</p>
				</div>
			)}
			{interactive && !config.modelUrl && !loading && (
				<label
					htmlFor='livliv-model-file'
					className='absolute inset-0 z-10 m-auto flex h-fit max-w-sm cursor-pointer flex-col items-center gap-3 rounded-3xl border border-primary/40 border-dashed bg-card/85 p-7 text-center'
				>
					<Upload className='size-8 text-primary' />
					<strong>Cargar modelo LivLiv (.livliv)</strong>
					<span className='text-muted-foreground text-xs'>Selecciona tu paquete de personaje.</span>
				</label>
			)}
		</div>
	);
}
