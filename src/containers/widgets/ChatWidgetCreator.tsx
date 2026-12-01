'use client';

import { type SavedChatWidget, getSettings, saveSettings } from '@/api/settings';
import { useAuth } from '@clerk/nextjs';
import { Heart, Sparkles, Star } from 'lucide-react';
import { useEffect, useState } from 'react';

const starterDesigns = ['Noche estelar', 'Jardín ilustrado'];
const messageShapes = [
	{ id: 'rectangular', label: 'Rectangular', radius: '0px' },
	{ id: 'rounded', label: 'Redondeada', radius: '12px' },
	{ id: 'bubble', label: 'Globo', radius: '24px 24px 24px 4px' },
] as const;
type MessageShape = (typeof messageShapes)[number]['id'];
const decorativeIcons = [
	{ id: 'star', label: 'Estrella', Icon: Star },
	{ id: 'heart', label: 'Corazón', Icon: Heart },
	{ id: 'sparkles', label: 'Destellos', Icon: Sparkles },
] as const;
type DecorativeIcon = (typeof decorativeIcons)[number]['id'] | null;
const iconPositions = [
	{
		id: 'top-left',
		label: 'Esquina superior izquierda',
		style: { top: '-8px', right: 'auto', bottom: 'auto', left: '-8px' },
	},
	{
		id: 'top-right',
		label: 'Esquina superior derecha',
		style: { top: '-8px', right: '-8px', bottom: 'auto', left: 'auto' },
	},
	{
		id: 'bottom-left',
		label: 'Esquina inferior izquierda',
		style: { top: 'auto', right: 'auto', bottom: '-8px', left: '-8px' },
	},
	{
		id: 'bottom-right',
		label: 'Esquina inferior derecha',
		style: { top: 'auto', right: '-8px', bottom: '-8px', left: 'auto' },
	},
] as const;
type IconPosition = (typeof iconPositions)[number]['id'];
const sampleMessages = [
	{ username: 'Luna', role: 'Suscriptora', text: '¡Hola, chat!' },
	{ username: 'Shandrew', role: 'Moderador', text: '¿Qué tal el directo?' },
];

export function ChatWidgetCreator() {
	const { getToken, isLoaded, isSignedIn } = useAuth();
	const [design, setDesign] = useState(starterDesigns[0]);
	const [messageShape, setMessageShape] = useState<MessageShape>('rounded');
	const [decorativeIcon, setDecorativeIcon] = useState<DecorativeIcon>(null);
	const [iconPosition, setIconPosition] = useState<IconPosition>('top-right');
	const [messageBorderWidth, setMessageBorderWidth] = useState(1);
	const [messageBorderColor, setMessageBorderColor] = useState('#8b7cff');
	const [accentColor, setAccentColor] = useState('#8b7cff');
	const [savedWidgets, setSavedWidgets] = useState<SavedChatWidget[]>([]);
	const [saveError, setSaveError] = useState('');
	const [loadError, setLoadError] = useState('');
	const [loadAttempt, setLoadAttempt] = useState(0);
	const [isLoadingWidgets, setIsLoadingWidgets] = useState(true);
	const [isSaving, setIsSaving] = useState(false);
	const isValidAccentColor = /^#[\da-f]{6}$/i.test(accentColor);
	useEffect(() => {
		if (!isLoaded) return;
		if (!isSignedIn) {
			setIsLoadingWidgets(false);
			return;
		}
		let active = true;
		setIsLoadingWidgets(true);
		setLoadError('');
		void getToken()
			.then((token) => getSettings({ token }))
			.then(({ settings }) => {
				if (active) setSavedWidgets(settings?.chat_widgets ?? []);
			})
			.catch(() => {
				if (active) setLoadError('No se pudieron cargar tus widgets.');
			})
			.finally(() => {
				if (active) setIsLoadingWidgets(false);
			});
		return () => {
			active = false;
		};
	}, [getToken, isLoaded, isSignedIn, loadAttempt]);
	const saveWidget = async () => {
		if (isSaving || !isValidAccentColor) return;
		setIsSaving(true);
		try {
			const next = [
				...savedWidgets,
				{
					id: crypto.randomUUID(),
					name: design,
					design,
					accentColor,
					messageShape,
					messageBorderWidth,
					messageBorderColor,
					decorativeIcon,
					iconPosition,
				},
			];
			await saveSettings({ chat_widgets: next }, { token: await getToken() });
			setSavedWidgets(next);
			setSaveError('');
		} catch {
			setSaveError('No se pudo guardar el widget. Inténtalo de nuevo.');
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<main className='mx-auto grid w-full max-w-6xl gap-6 p-6 lg:grid-cols-[minmax(16rem,0.8fr)_1.2fr]'>
			<section className='space-y-4'>
				<h1 className='font-display font-semibold text-2xl'>Creador de widgets de chat</h1>
				<button
					type='button'
					onClick={() => void saveWidget()}
					disabled={
						!isLoaded ||
						!isSignedIn ||
						isLoadingWidgets ||
						Boolean(loadError) ||
						isSaving ||
						!isValidAccentColor
					}
					className='rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50'
				>
					{isSaving ? 'Guardando…' : 'Guardar widget'}
				</button>
				{saveError && (
					<p role='alert' className='text-destructive text-xs'>
						{saveError}
					</p>
				)}
				{loadError && (
					<div className='space-y-1'>
						<p role='alert' className='text-destructive text-sm'>
							{loadError} Para evitar sobrescribir tus datos, no se habilitó el guardado.
						</p>
						<button
							type='button'
							onClick={() => setLoadAttempt((attempt) => attempt + 1)}
							className='font-medium text-primary text-sm underline underline-offset-4'
						>
							Reintentar carga
						</button>
					</div>
				)}
				{!isValidAccentColor && (
					<p role='alert' className='text-destructive text-xs'>
						Escribe un color hexadecimal válido, por ejemplo #8b7cff.
					</p>
				)}
				{(!isLoaded || isLoadingWidgets) && (
					<output className='text-muted-foreground text-sm'>
						{!isLoaded ? 'Comprobando tu sesión…' : 'Cargando tus widgets…'}
					</output>
				)}
				{isLoaded && !isSignedIn && (
					<p className='text-muted-foreground text-sm'>
						Inicia sesión para guardar tus widgets en tu cuenta.
					</p>
				)}
				<div className='grid gap-1'>
					{savedWidgets.map((widget) => (
						<button
							key={widget.id}
							type='button'
							onClick={() => {
								setDesign(widget.design);
								setAccentColor(widget.accentColor);
								setMessageShape(widget.messageShape ?? 'rounded');
								setMessageBorderWidth(widget.messageBorderWidth ?? 1);
								setMessageBorderColor(widget.messageBorderColor ?? '#8b7cff');
								setDecorativeIcon(widget.decorativeIcon ?? null);
								setIconPosition(widget.iconPosition ?? 'top-right');
							}}
							className='text-left text-primary text-xs underline'
						>
							Abrir {widget.name}
						</button>
					))}
				</div>
				<h2 className='font-medium text-sm'>Elige un diseño inicial</h2>
				<div className='grid gap-2 sm:grid-cols-2 lg:grid-cols-1'>
					{starterDesigns.map((starter) => (
						<button
							key={starter}
							type='button'
							onClick={() => setDesign(starter)}
							aria-pressed={design === starter}
							className='rounded-xl border border-border bg-card p-4 text-left font-medium text-sm aria-pressed:border-primary aria-pressed:bg-primary/10'
						>
							{starter}
						</button>
					))}
				</div>
				<fieldset className='grid gap-2'>
					<legend className='text-sm'>Forma del mensaje</legend>
					<div className='grid grid-cols-3 gap-2'>
						{messageShapes.map((shape) => (
							<button
								key={shape.id}
								type='button'
								aria-pressed={messageShape === shape.id}
								onClick={() => setMessageShape(shape.id)}
								className='min-h-11 rounded-lg border border-border bg-card px-2 py-2 text-xs aria-pressed:border-primary aria-pressed:bg-primary/10'
							>
								{shape.label}
							</button>
						))}
					</div>
				</fieldset>
				<fieldset className='grid gap-2'>
					<legend className='text-sm'>Icono decorativo</legend>
					<div className='grid grid-cols-2 gap-2'>
						<button
							type='button'
							aria-pressed={decorativeIcon === null}
							onClick={() => setDecorativeIcon(null)}
							className='flex min-h-11 items-center justify-center rounded-lg border border-border bg-card px-2 py-2 text-xs aria-pressed:border-primary aria-pressed:bg-primary/10'
						>
							Sin icono
						</button>
						{decorativeIcons.map(({ id, label, Icon }) => (
							<button
								key={id}
								type='button'
								aria-pressed={decorativeIcon === id}
								onClick={() => setDecorativeIcon(id)}
								className='flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card px-2 py-2 text-xs aria-pressed:border-primary aria-pressed:bg-primary/10'
							>
								<Icon aria-hidden='true' size={16} />
								{label}
							</button>
						))}
					</div>
				</fieldset>
				<fieldset className='grid gap-2'>
					<legend className='text-sm'>Posición del icono</legend>
					<div className='grid grid-cols-2 gap-2'>
						{iconPositions.map((position) => (
							<button
								key={position.id}
								type='button'
								aria-pressed={iconPosition === position.id}
								disabled={!decorativeIcon}
								onClick={() => setIconPosition(position.id)}
								className='min-h-11 rounded-lg border border-border bg-card px-2 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary/10'
							>
								{position.label}
							</button>
						))}
					</div>
				</fieldset>
				<label className='grid gap-2 text-sm'>
					Grosor del borde: {messageBorderWidth}px
					<input
						aria-label='Grosor del borde'
						type='range'
						min='1'
						max='4'
						step='1'
						value={messageBorderWidth}
						onChange={(event) => setMessageBorderWidth(Number(event.target.value))}
					/>
				</label>
				<label className='grid gap-2 text-sm'>
					Color del borde
					<input
						aria-label='Color del borde'
						type='color'
						value={messageBorderColor}
						onChange={(event) => setMessageBorderColor(event.target.value)}
						className='h-11 w-full rounded-md border border-input bg-background p-1'
					/>
				</label>
				<label className='grid gap-2 text-sm'>
					Color de acento
					<input
						aria-label='Color de acento'
						type='text'
						value={accentColor}
						aria-invalid={!isValidAccentColor}
						onChange={(event) => setAccentColor(event.target.value)}
						className='h-10 rounded-md border border-input bg-background px-3 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					/>
				</label>
			</section>
			<section
				aria-label='Vista previa del widget'
				className='flex min-h-80 items-center justify-center rounded-2xl border border-border bg-muted/20 p-6'
			>
				<article
					style={{ borderColor: isValidAccentColor ? accentColor : undefined }}
					className='w-full max-w-xl rounded-2xl border-2 bg-card p-4 shadow-lg'
				>
					<div
						className='mb-3 inline-flex rounded-full px-3 py-1 font-semibold text-white text-xs'
						style={{ backgroundColor: isValidAccentColor ? accentColor : undefined }}
					>
						Shandrew
					</div>
					<p className='mb-3 text-muted-foreground text-sm'>Tu mensaje aparecerá aquí</p>
					<div className='mb-3 text-muted-foreground text-xs'>{design}</div>
					<div className='space-y-2'>
						{sampleMessages.map((message) => (
							<div
								key={message.username}
								style={{
									borderRadius: messageShapes.find((shape) => shape.id === messageShape)?.radius,
									border: `${messageBorderWidth}px solid ${messageBorderColor}`,
								}}
								className='relative bg-muted/50 p-3'
							>
								{decorativeIcon &&
									(() => {
										const icon = decorativeIcons.find(({ id }) => id === decorativeIcon);
										if (!icon) return null;
										const Icon = icon.Icon;
										return (
											<span
												role='img'
												aria-label={`Icono decorativo: ${icon.label}`}
												style={iconPositions.find(({ id }) => id === iconPosition)?.style}
												className='absolute rounded-full bg-card p-1 text-primary shadow-sm'
											>
												<Icon aria-hidden='true' size={16} />
											</span>
										);
									})()}
								<div className='mb-1 flex items-center gap-2 text-xs'>
									<strong>{message.username}</strong>
									<span
										className='rounded px-1.5 py-0.5 text-white text-xs'
										style={{ backgroundColor: isValidAccentColor ? accentColor : undefined }}
									>
										{message.role}
									</span>
								</div>
								<p className='text-sm'>{message.text}</p>
							</div>
						))}
					</div>
				</article>
			</section>
		</main>
	);
}
