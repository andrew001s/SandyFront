'use client';

import {
	type SavedChatWidget,
	createWidgetAccessToken,
	deleteWidgetImage,
	getSettings,
	revokeWidgetAccessToken,
	saveSettings,
	uploadWidgetImage,
} from '@/api/settings';
import { useAuth } from '@clerk/nextjs';
import { Heart, Sparkles, Star } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useState } from 'react';

const starterDesigns = ['Noche estelar', 'Jardín ilustrado'];
const chatFonts = [
	{ id: 'sans', label: 'Atkinson Hyperlegible', family: 'var(--font-sans)' },
	{ id: 'display', label: 'Bricolage Grotesque', family: 'var(--font-display)' },
	{ id: 'geist', label: 'Geist', family: 'var(--font-geist-sans)' },
	{ id: 'mono', label: 'Geist Mono', family: 'var(--font-geist-mono)' },
	{ id: 'unbounded', label: 'Unbounded', family: 'var(--font-unbounded)' },
] as const;
type ChatFont = (typeof chatFonts)[number]['id'];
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
const pronounOptions = [
	{ value: 'none', label: 'No mostrar' },
	{ value: 'she/her', label: 'she/her' },
	{ value: 'he/him', label: 'he/him' },
	{ value: 'they/them', label: 'they/them' },
] as const;
type Pronouns = (typeof pronounOptions)[number]['value'];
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
const chatRoles = [...new Set(sampleMessages.map(({ role }) => role))];

export function ChatWidgetCreator() {
	const { getToken, isLoaded, isSignedIn } = useAuth();
	const [design, setDesign] = useState(starterDesigns[0]);
	const [messageShape, setMessageShape] = useState<MessageShape>('rounded');
	const [decorativeIcon, setDecorativeIcon] = useState<DecorativeIcon>(null);
	const [iconPosition, setIconPosition] = useState<IconPosition>('top-right');
	const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
	const [imageAssetPath, setImageAssetPath] = useState<string | null>(null);
	const [imageSize, setImageSize] = useState(40);
	const [widgetId, setWidgetId] = useState(() => crypto.randomUUID());
	const [isUploadingImage, setIsUploadingImage] = useState(false);
	const [imageUploadError, setImageUploadError] = useState('');
	const [messageBorderWidth, setMessageBorderWidth] = useState(1);
	const [messageBorderColor, setMessageBorderColor] = useState('#8b7cff');
	const [messageBackgroundColor, setMessageBackgroundColor] = useState('#292333');
	const [messageTextColor, setMessageTextColor] = useState('#f8f7ff');
	const [usernameColor, setUsernameColor] = useState('#f8f7ff');
	const [pronouns, setPronouns] = useState<Pronouns>('none');
	const [accentColor, setAccentColor] = useState('#8b7cff');
	const [fontStyle, setFontStyle] = useState<ChatFont>('sans');
	const [messageFontSize, setMessageFontSize] = useState(16);
	const [selectedBadgeRole, setSelectedBadgeRole] = useState(chatRoles[0]);
	const [roleColors, setRoleColors] = useState<Record<string, string>>({
		Suscriptora: '#8b7cff',
		Moderador: '#8b7cff',
	});
	const [savedWidgets, setSavedWidgets] = useState<SavedChatWidget[]>([]);
	const [saveError, setSaveError] = useState('');
	const [loadError, setLoadError] = useState('');
	const [loadAttempt, setLoadAttempt] = useState(0);
	const [isLoadingWidgets, setIsLoadingWidgets] = useState(true);
	const [isSaving, setIsSaving] = useState(false);
	const [overlayToken, setOverlayToken] = useState<string | null>(null);
	const [isManagingOverlayLink, setIsManagingOverlayLink] = useState(false);
	const [overlayLinkError, setOverlayLinkError] = useState('');
	const isValidAccentColor = /^#[\da-f]{6}$/i.test(accentColor);
	const isCurrentWidgetSaved = savedWidgets.some((widget) => widget.id === widgetId);
	const overlayUrl =
		overlayToken && typeof window !== 'undefined'
			? new URL(`/chat-widgets/overlay/${overlayToken}`, window.location.origin).toString()
			: '';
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
			const widget = {
				id: widgetId,
				name: design,
				design,
				accentColor,
				fontStyle,
				messageFontSize,
				messageShape,
				messageBorderWidth,
				messageBorderColor,
				messageBackgroundColor,
				messageTextColor,
				usernameColor,
				pronouns,
				decorativeIcon,
				iconPosition,
				roleColors,
				imageUrl: imagePreviewUrl ?? undefined,
				imageAssetPath: imageAssetPath ?? undefined,
				imageSize,
			};
			const next = savedWidgets.some((savedWidget) => savedWidget.id === widgetId)
				? [...savedWidgets.filter((savedWidget) => savedWidget.id !== widgetId), widget]
				: [...savedWidgets, widget];
			await saveSettings({ chat_widgets: next }, { token: await getToken() });
			setSavedWidgets(next);
			setSaveError('');
		} catch {
			setSaveError('No se pudo guardar el widget. Inténtalo de nuevo.');
		} finally {
			setIsSaving(false);
		}
	};
	const createOverlayLink = async () => {
		if (!isCurrentWidgetSaved || isManagingOverlayLink) return;
		setIsManagingOverlayLink(true);
		setOverlayLinkError('');
		try {
			setOverlayToken(await createWidgetAccessToken(widgetId, { token: await getToken() }));
		} catch {
			setOverlayLinkError('No se pudo crear el enlace privado. Inténtalo de nuevo.');
		} finally {
			setIsManagingOverlayLink(false);
		}
	};
	const revokeOverlayLink = async () => {
		if (isManagingOverlayLink) return;
		setIsManagingOverlayLink(true);
		setOverlayLinkError('');
		try {
			await revokeWidgetAccessToken(widgetId, { token: await getToken() });
			setOverlayToken(null);
		} catch {
			setOverlayLinkError('No se pudo revocar el enlace. Inténtalo de nuevo.');
		} finally {
			setIsManagingOverlayLink(false);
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
						isUploadingImage ||
						!isValidAccentColor
					}
					className='rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50'
				>
					{isSaving ? 'Guardando…' : 'Guardar widget'}
				</button>
				<div className='grid gap-2 rounded-xl border border-border p-3'>
					<button
						type='button'
						onClick={() => void createOverlayLink()}
						disabled={!isCurrentWidgetSaved || isManagingOverlayLink || isSaving}
						className='min-h-10 rounded-lg border border-border bg-card px-3 font-medium text-sm disabled:cursor-not-allowed disabled:opacity-50'
					>
						{overlayToken ? 'Renovar enlace privado' : 'Generar enlace privado'}
					</button>
					{overlayUrl && (
						<>
							<label className='grid gap-2 text-xs'>
								URL privada del widget
								<input
									aria-label='URL privada del widget'
									readOnly
									value={overlayUrl}
									onFocus={(event) => event.currentTarget.select()}
									className='h-10 w-full rounded-md border border-input bg-background px-3 font-mono text-xs'
								/>
							</label>
							<button
								type='button'
								onClick={() => void revokeOverlayLink()}
								disabled={isManagingOverlayLink}
								className='justify-self-start font-medium text-destructive text-xs underline underline-offset-4 disabled:opacity-50'
							>
								Revocar enlace privado
							</button>
						</>
					)}
					{isManagingOverlayLink && (
						<output className='text-muted-foreground text-xs'>Actualizando enlace…</output>
					)}
					{overlayLinkError && (
						<p role='alert' className='text-destructive text-xs'>
							{overlayLinkError}
						</p>
					)}
				</div>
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
								setFontStyle(widget.fontStyle ?? 'sans');
								setMessageFontSize(widget.messageFontSize ?? 16);
								setMessageShape(widget.messageShape ?? 'rounded');
								setMessageBorderWidth(widget.messageBorderWidth ?? 1);
								setMessageBorderColor(widget.messageBorderColor ?? '#8b7cff');
								setMessageBackgroundColor(widget.messageBackgroundColor ?? '#292333');
								setMessageTextColor(widget.messageTextColor ?? '#f8f7ff');
								setUsernameColor(widget.usernameColor ?? '#f8f7ff');
								setPronouns(widget.pronouns ?? 'none');
								setDecorativeIcon(widget.decorativeIcon ?? null);
								setIconPosition(widget.iconPosition ?? 'top-right');
								setRoleColors(
									widget.roleColors ?? { Suscriptora: '#8b7cff', Moderador: '#8b7cff' },
								);
								setWidgetId(widget.id);
								setOverlayToken(null);
								setImagePreviewUrl(widget.imageUrl ?? null);
								setImageAssetPath(widget.imageAssetPath ?? null);
								setImageSize(widget.imageSize ?? 40);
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
							onClick={() => {
								setDesign(starter);
								setWidgetId(crypto.randomUUID());
								setOverlayToken(null);
								setImagePreviewUrl(null);
								setImageAssetPath(null);
							}}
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
					<legend className='text-sm'>Imagen decorativa</legend>
					<input
						aria-label='Imagen decorativa'
						type='file'
						accept='image/png,image/jpeg,image/webp'
						disabled={isUploadingImage}
						onChange={async (event) => {
							const file = event.target.files?.[0];
							if (!file) return;
							setIsUploadingImage(true);
							setImageUploadError('');
							try {
								const token = await getToken();
								const uploaded = await uploadWidgetImage(file, widgetId, { token });
								if (imageAssetPath) {
									try {
										await deleteWidgetImage(imageAssetPath, { token });
									} catch (error) {
										try {
											await deleteWidgetImage(uploaded.asset_path, { token });
										} catch {
											// Keep the current image if the previous asset could not be revoked.
										}
										throw error;
									}
								}
								setImagePreviewUrl(uploaded.image_url);
								setImageAssetPath(uploaded.asset_path);
							} catch {
								setImageUploadError('No se pudo subir la imagen. Inténtalo de nuevo.');
							} finally {
								setIsUploadingImage(false);
								event.target.value = '';
							}
						}}
						className='block w-full text-sm'
					/>
					{isUploadingImage && (
						<output className='text-muted-foreground text-xs'>Subiendo imagen…</output>
					)}
					{imageUploadError && (
						<p role='alert' className='text-destructive text-xs'>
							{imageUploadError}
						</p>
					)}
					{imagePreviewUrl && (
						<>
							<label className='grid gap-2 text-sm'>
								Tamaño de la imagen decorativa: {imageSize} px
								<input
									aria-label='Tamaño de la imagen'
									type='range'
									min='24'
									max='120'
									step='4'
									value={imageSize}
									onChange={(event) => setImageSize(Number(event.target.value))}
								/>
							</label>
							<button
								type='button'
								disabled={isUploadingImage}
								onClick={async () => {
									if (!imageAssetPath) {
										setImagePreviewUrl(null);
										return;
									}
									setIsUploadingImage(true);
									setImageUploadError('');
									try {
										await deleteWidgetImage(imageAssetPath, { token: await getToken() });
										setImagePreviewUrl(null);
										setImageAssetPath(null);
									} catch {
										setImageUploadError('No se pudo quitar la imagen. Inténtalo de nuevo.');
									} finally {
										setIsUploadingImage(false);
									}
								}}
								className='justify-self-start font-medium text-primary text-sm underline underline-offset-4'
							>
								Quitar imagen
							</button>
						</>
					)}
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
					Color de fondo del mensaje
					<input
						aria-label='Color de fondo del mensaje'
						type='color'
						value={messageBackgroundColor}
						onChange={(event) => setMessageBackgroundColor(event.target.value)}
						className='h-11 w-full rounded-md border border-input bg-background p-1'
					/>
				</label>
				<label className='grid gap-2 text-sm'>
					Color del texto del mensaje
					<input
						aria-label='Color del texto del mensaje'
						type='color'
						value={messageTextColor}
						onChange={(event) => setMessageTextColor(event.target.value)}
						className='h-11 w-full rounded-md border border-input bg-background p-1'
					/>
				</label>
				<label className='grid gap-2 text-sm'>
					Color del nombre de usuario
					<input
						aria-label='Color del nombre de usuario'
						type='color'
						value={usernameColor}
						onChange={(event) => setUsernameColor(event.target.value)}
						className='h-11 w-full rounded-md border border-input bg-background p-1'
					/>
				</label>
				<label className='grid gap-2 text-sm'>
					Pronombres del mensaje
					<select
						aria-label='Pronombres del mensaje'
						value={pronouns}
						onChange={(event) => setPronouns(event.target.value as Pronouns)}
						className='h-10 rounded-md border border-input bg-background px-3'
					>
						{pronounOptions.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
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
				<label className='grid gap-2 text-sm'>
					Tipografía del chat
					<select
						aria-label='Tipografía del chat'
						value={fontStyle}
						onChange={(event) => setFontStyle(event.target.value as ChatFont)}
						className='h-10 rounded-md border border-input bg-background px-3'
					>
						{chatFonts.map((font) => (
							<option key={font.id} value={font.id}>
								{font.label}
							</option>
						))}
					</select>
				</label>
				<label className='grid gap-2 text-sm'>
					Tamaño del mensaje: {messageFontSize} px
					<input
						aria-label='Tamaño del mensaje'
						type='range'
						min='12'
						max='24'
						step='1'
						value={messageFontSize}
						onChange={(event) => setMessageFontSize(Number(event.target.value))}
					/>
				</label>
				<label className='grid gap-2 text-sm'>
					Rol de la insignia
					<select
						aria-label='Rol de la insignia'
						value={selectedBadgeRole}
						onChange={(event) => setSelectedBadgeRole(event.target.value)}
						className='h-10 rounded-md border border-input bg-background px-3'
					>
						{chatRoles.map((role) => (
							<option key={role} value={role}>
								{role}
							</option>
						))}
					</select>
				</label>
				<label className='grid gap-2 text-sm'>
					Color de la insignia
					<input
						aria-label='Color de la insignia'
						type='color'
						value={roleColors[selectedBadgeRole] ?? accentColor}
						onChange={(event) =>
							setRoleColors((colors) => ({ ...colors, [selectedBadgeRole]: event.target.value }))
						}
						className='h-11 w-full rounded-md border border-input bg-background p-1'
					/>
				</label>
			</section>
			<section
				aria-label='Vista previa del widget'
				className='flex min-h-80 items-center justify-center rounded-2xl border border-border bg-muted/20 p-6'
			>
				<article
					style={{
						borderColor: isValidAccentColor ? accentColor : undefined,
						fontFamily: chatFonts.find((font) => font.id === fontStyle)?.family,
					}}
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
									backgroundColor: messageBackgroundColor,
								}}
								className='relative p-3'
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
								{imagePreviewUrl && (
									<Image
										alt=''
										src={imagePreviewUrl}
										width={imageSize}
										height={imageSize}
										unoptimized
										style={{
											...iconPositions.find(({ id }) => id === iconPosition)?.style,
											width: `${imageSize}px`,
											height: `${imageSize}px`,
										}}
										className='pointer-events-none absolute object-contain drop-shadow-sm'
									/>
								)}
								<div className='mb-1 flex items-center gap-2 text-xs'>
									<strong style={{ color: usernameColor }}>{message.username}</strong>
									{pronouns !== 'none' && (
										<span className='text-muted-foreground'>({pronouns})</span>
									)}
									<span
										className='rounded px-1.5 py-0.5 text-white text-xs'
										style={{ backgroundColor: roleColors[message.role] ?? accentColor }}
									>
										{message.role}
									</span>
								</div>
								<p
									className='text-sm'
									style={{ fontSize: `${messageFontSize}px`, color: messageTextColor }}
								>
									{message.text}
								</p>
							</div>
						))}
					</div>
				</article>
			</section>
		</main>
	);
}
