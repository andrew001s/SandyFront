'use client';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
	DEFAULT_SPEECH_CAPTION_SETTINGS,
	type SpeechCaptionSettings,
	type SpeechCaptionState,
	speechCaptionManager,
} from '@/lib/speechCaptionManager';
import { Captions, Move, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export function CaptionsOverlayButton() {
	const [open, setOpen] = useState(false);
	const [state, setState] = useState<SpeechCaptionState>(() => speechCaptionManager.getState());
	const settings = state.settings;

	useEffect(() => speechCaptionManager.subscribe(setState), []);

	const update = (partial: Partial<SpeechCaptionSettings>) => {
		speechCaptionManager.setSettings({ ...settings, ...partial });
	};

	return (
		<div className='pointer-events-auto relative'>
			<Button
				aria-expanded={open}
				aria-label='Configurar subtítulos del overlay'
				className='h-8 shrink-0 gap-1.5 bg-background/85 px-2 text-xs'
				onClick={() => setOpen((value) => !value)}
				size='sm'
				variant='ghost'
			>
				<Captions aria-hidden='true' className='size-3.5' />
				<span>Subtítulos</span>
			</Button>
			{open && (
				<section
					aria-label='Ajustes de subtítulos'
					className='absolute top-full right-0 z-50 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-2 text-card-foreground shadow-xl'
				>
					<div className='flex items-center justify-between gap-2 border-border border-b pb-2'>
						<div>
							<h2 className='font-semibold text-sm'>Subtítulos</h2>
							<p className='text-[11px] text-muted-foreground'>En el overlay del avatar</p>
						</div>
						<Switch
							aria-label='Activar subtítulos'
							checked={settings.enabled}
							onCheckedChange={(enabled) => update({ enabled })}
						/>
					</div>
					<div className='mt-1.5 space-y-1.5'>
						<div className='rounded border border-border p-1'>
							<p className='mb-0.5 text-[9px] text-muted-foreground'>Vista previa</p>
							<p
								className='rounded px-1.5 py-1 text-center font-semibold leading-snug'
								style={{
									fontSize: Math.min(20, Math.max(13, settings.fontSize * 0.55)),
									color: settings.textColor,
									backgroundColor: `color-mix(in srgb, ${settings.backgroundColor} ${settings.backgroundOpacity}%, transparent)`,
								}}
							>
								Así se verá el subtítulo
							</p>
						</div>
						<label className='block text-[11px]'>
							<span className='flex justify-between gap-3'>
								<span>Tamaño del texto</span>
								<span className='text-muted-foreground'>{settings.fontSize}px</span>
							</span>
							<input
								aria-label='Tamaño del texto de subtítulos'
								className='mt-1.5 block h-1.5 w-full cursor-pointer accent-primary'
								max={64}
								min={16}
								onChange={(event) => update({ fontSize: Number(event.target.value) })}
								type='range'
								value={settings.fontSize}
							/>
						</label>
						<div className='grid grid-cols-2 gap-2'>
							<label className='flex items-center justify-between gap-2 text-[11px]'>
								<span>Texto</span>
								<input
									aria-label='Color del texto de subtítulos'
									className='size-6 cursor-pointer rounded border border-border bg-transparent p-0.5'
									onChange={(event) => update({ textColor: event.target.value })}
									type='color'
									value={settings.textColor}
								/>
							</label>
							<label className='flex items-center justify-between gap-2 text-[11px]'>
								<span>Fondo</span>
								<input
									aria-label='Color del fondo de subtítulos'
									className='size-6 cursor-pointer rounded border border-border bg-transparent p-0.5'
									onChange={(event) => update({ backgroundColor: event.target.value })}
									type='color'
									value={settings.backgroundColor}
								/>
							</label>
						</div>
						<label className='block text-[11px]'>
							<span className='flex justify-between gap-3'>
								<span>Opacidad del fondo</span>
								<span className='text-muted-foreground'>{settings.backgroundOpacity}%</span>
							</span>
							<input
								aria-label='Opacidad del fondo de subtítulos'
								className='mt-1.5 block h-1.5 w-full cursor-pointer accent-primary'
								max={95}
								min={0}
								onChange={(event) => update({ backgroundOpacity: Number(event.target.value) })}
								type='range'
								value={settings.backgroundOpacity}
							/>
						</label>
						<div className='space-y-1 border-border border-t pt-1.5'>
							<p className='text-[9px] text-muted-foreground'>
								La muestra aparece sobre el avatar; arrástrala para ubicarla.
							</p>
							<div className='flex items-center justify-between gap-2'>
								<Button
									aria-pressed={state.previewing}
									className='h-7 gap-1 px-2 text-xs'
									onClick={() => speechCaptionManager.setPreviewing(!state.previewing)}
									size='sm'
									variant={state.previewing ? 'secondary' : 'ghost'}
								>
									<Move aria-hidden='true' className='size-3' />
									{state.previewing ? 'Ocultar' : 'Ver vista previa'}
								</Button>
								<Button
									aria-label='Restablecer diseño de subtítulos'
									className='h-7 shrink-0 gap-1 px-2 text-xs'
									onClick={() => {
										speechCaptionManager.setSettings({
											...DEFAULT_SPEECH_CAPTION_SETTINGS,
											enabled: settings.enabled,
										});
										speechCaptionManager.setPreviewing(true);
									}}
									size='sm'
									variant='ghost'
								>
									<RotateCcw aria-hidden='true' className='size-3' />
									Restablecer
								</Button>
							</div>
						</div>
					</div>
				</section>
			)}
		</div>
	);
}

export function SpeechCaptionsLayer({
	editable = false,
	viewportFixed = false,
}: {
	editable?: boolean;
	viewportFixed?: boolean;
}) {
	const [state, setState] = useState<SpeechCaptionState>(() => speechCaptionManager.getState());
	const { text, settings, previewing } = state;
	const isEditing = editable && previewing;
	const displayText = text || (isEditing ? 'Arrastra para ubicar los subtítulos' : '');

	useEffect(() => speechCaptionManager.subscribe(setState), []);

	if ((!settings.enabled && !isEditing) || !displayText) return null;

	const moveToPointer = (event: React.PointerEvent<HTMLParagraphElement>, commit = false) => {
		const bounds = event.currentTarget.parentElement?.parentElement?.getBoundingClientRect();
		if (!bounds) return;
		const x = ((event.clientX - bounds.left) / bounds.width) * 100;
		const y = ((event.clientY - bounds.top) / bounds.height) * 100;
		speechCaptionManager.setSettings({ ...settings, x, y }, commit, commit);
	};

	const layer = (
		<div
			aria-atomic='true'
			aria-live='polite'
			className={`pointer-events-none inset-0 ${viewportFixed ? 'fixed' : 'absolute'} z-50`}
			style={viewportFixed ? { zIndex: 1000 } : undefined}
		>
			<p
				className={`-translate-x-1/2 -translate-y-1/2 absolute max-w-[88%] whitespace-pre-wrap rounded-lg px-4 py-2 text-center font-semibold leading-snug [text-shadow:0_2px_3px_rgba(0,0,0,0.9)] ${isEditing ? 'pointer-events-auto cursor-grab touch-none active:cursor-grabbing' : ''}`}
				onKeyDown={
					isEditing
						? (event) => {
								const step = event.shiftKey ? 5 : 1;
								const update =
									event.key === 'ArrowLeft'
										? { x: settings.x - step }
										: event.key === 'ArrowRight'
											? { x: settings.x + step }
											: event.key === 'ArrowUp'
												? { y: settings.y - step }
												: event.key === 'ArrowDown'
													? { y: settings.y + step }
													: null;
								if (update) {
									event.preventDefault();
									speechCaptionManager.setSettings({ ...settings, ...update });
								}
							}
						: undefined
				}
				onPointerDown={
					isEditing
						? (event) => {
								event.preventDefault();
								event.stopPropagation();
								event.currentTarget.setPointerCapture(event.pointerId);
							}
						: undefined
				}
				onPointerMove={
					isEditing
						? (event) => {
								if (event.currentTarget.hasPointerCapture(event.pointerId)) moveToPointer(event);
							}
						: undefined
				}
				onPointerUp={
					isEditing
						? (event) => {
								if (event.currentTarget.hasPointerCapture(event.pointerId)) {
									moveToPointer(event, true);
									event.currentTarget.releasePointerCapture(event.pointerId);
								}
							}
						: undefined
				}
				style={{
					left: `${settings.x}%`,
					top: `${settings.y}%`,
					fontSize: settings.fontSize,
					color: settings.textColor,
					backgroundColor: `color-mix(in srgb, ${settings.backgroundColor} ${settings.backgroundOpacity}%, transparent)`,
				}}
				tabIndex={isEditing ? 0 : undefined}
			>
				{displayText}
			</p>
		</div>
	);

	// A portal escapes the WebGL canvas' stacking context in browser-source overlays.
	if (viewportFixed && typeof document !== 'undefined') return createPortal(layer, document.body);
	return layer;
}
