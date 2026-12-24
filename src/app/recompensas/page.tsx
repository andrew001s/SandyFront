'use client';

import {
	type StreamReward,
	type TikTokCatalog,
	getRewards,
	getTikTokCatalog,
	saveRewards,
} from '@/api/sandycore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DashboardShell } from '@/containers/dashboard/DashboardShell';
import { Gift, Save, Sparkles } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { SiKick, SiTiktok, SiTwitch } from 'react-icons/si';
import { toast } from 'sonner';
import { GiftPreview } from './GiftPreview';
import { SocialEvents } from './SocialEvents';
import styles from './gifts.module.css';

const batchSize = 24;
const rewardKey = (reward: StreamReward) => `${reward.platform}:${reward.reward_id}`;

export default function RecompensasPage() {
	const [rewards, setRewards] = useState<Record<StreamReward['platform'], StreamReward[]>>({
		twitch: [],
		kick: [],
		tiktok: [],
	});
	const [loading, setLoading] = useState(true);
	const original = useRef(new Map<string, StreamReward>());
	const [saving, setSaving] = useState(false);

	const [catalog, setCatalog] = useState<TikTokCatalog['status'] | 'idle' | 'loading' | 'error'>(
		'idle',
	);
	const [socialVisited, setSocialVisited] = useState(false);
	const [section, setSection] = useState('gifts');
	const [query, setQuery] = useState('');
	const [limit, setLimit] = useState(batchSize);
	const search = query.trim().toLowerCase();
	const matches = rewards.tiktok.filter((gift) => gift.title.toLowerCase().includes(search));
	async function loadGifts() {
		setCatalog('loading');
		try {
			const result = await getTikTokCatalog();
			for (const gift of result.gifts) original.current.set(rewardKey(gift), gift);
			setRewards((prev) => ({ ...prev, tiktok: result.gifts }));
			setCatalog(result.status);
		} catch {
			setCatalog('error');
		}
	}

	const loadData = async () => {
		setLoading(true);
		try {
			const data = await getRewards();
			for (const reward of [...data.twitch, ...data.kick])
				original.current.set(rewardKey(reward), reward);
			setRewards((prev) => ({ ...prev, ...data }));
		} catch (error) {
			console.error(error);
			toast.error('Error al cargar las recompensas del servidor');
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		void loadData();
	}, []);

	const handleToggle = (platform: StreamReward['platform'], rewardId: string, enabled: boolean) => {
		setRewards((prev) => ({
			...prev,
			[platform]: prev[platform].map((r) => (r.reward_id === rewardId ? { ...r, enabled } : r)),
		}));
	};

	const handlePromptChange = (
		platform: StreamReward['platform'],
		rewardId: string,
		prompt: string,
	) => {
		setRewards((prev) => ({
			...prev,
			[platform]: prev[platform].map((r) => (r.reward_id === rewardId ? { ...r, prompt } : r)),
		}));
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			const changes = [...rewards.twitch, ...rewards.kick, ...rewards.tiktok].filter((gift) => {
				const saved = original.current.get(rewardKey(gift));
				return saved && (saved.enabled !== gift.enabled || saved.prompt !== gift.prompt);
			});

			if (changes.length) await saveRewards(changes);
			for (const gift of changes) original.current.set(rewardKey(gift), gift);
			toast.success('Configuración de recompensas guardada');
		} catch (error) {
			console.error(error);
			toast.error('Error al guardar la configuración de recompensas');
		} finally {
			setSaving(false);
		}
	};

	const renderSkeleton = (gifts = false) => (
		<div
			aria-hidden='true'
			className={`grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 ${gifts ? styles.loading : ''}`}
		>
			{[1, 2, 3].map((n) => (
				<div
					key={n}
					className='flex flex-col justify-between rounded-xl border border-border/80 bg-card p-5'
				>
					<div>
						<div className='flex items-center justify-between'>
							<div className='flex items-center gap-2.5'>
								{gifts ? (
									<div className='grid size-9 place-items-center rounded-lg bg-primary/10 text-primary'>
										<Gift className={styles.icon} size={20} />
									</div>
								) : (
									<Skeleton className='size-9 rounded-lg' />
								)}
								<Skeleton className='h-5 w-16 rounded-md' />
							</div>
							<Skeleton className='h-5 w-12 rounded-full' />
						</div>
						<Skeleton className='mt-4 h-5 w-3/4 rounded-md' />
					</div>
					<Skeleton className='mt-4 h-16 w-full rounded-lg' />
				</div>
			))}
		</div>
	);

	const renderRewardCard = (reward: StreamReward, platform: StreamReward['platform']) => {
		const isTwitch = platform === 'twitch';

		return (
			<div
				key={reward.reward_id}
				className={`flex flex-col justify-between rounded-xl border p-5 transition-all duration-150 ${
					reward.enabled
						? 'border-primary/50 bg-card shadow-xs'
						: 'border-border/80 bg-card hover:border-border'
				}`}
			>
				<div>
					<div className='flex flex-wrap items-center justify-between gap-3'>
						<div className='flex items-center gap-2.5'>
							{reward.image_url ? (
								<div className='flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700/70 bg-slate-900 p-1 shadow-xs'>
									<Image
										unoptimized={platform === 'tiktok'}
										src={reward.image_url}
										alt={reward.title}
										width={28}
										height={28}
										className='size-7 object-contain'
									/>
								</div>
							) : (
								<div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900 shadow-xs'>
									<Gift
										className={`size-4.5 ${isTwitch ? 'text-[#A78BFA]' : 'text-emerald-400'}`}
									/>
								</div>
							)}
							<span className='rounded-md border border-border/90 bg-muted/80 px-2 py-0.5 font-mono font-semibold text-[11px] text-foreground shadow-2xs'>
								{reward.cost === null ? (
									'Sin valor disponible'
								) : (
									<>
										{reward.cost.toLocaleString()}{' '}
										{platform === 'tiktok' ? (reward.cost === 1 ? 'diamante' : 'diamantes') : 'pts'}
									</>
								)}
							</span>
						</div>

						<div className='flex items-center gap-2'>
							<span
								className={
									reward.enabled
										? 'font-mono font-semibold text-[10px] text-emerald-600 uppercase tracking-wider dark:text-emerald-400'
										: 'font-medium font-mono text-[10px] text-muted-foreground uppercase tracking-wider'
								}
							>
								{platform === 'tiktok'
									? reward.enabled
										? 'Personalizado'
										: 'Auto'
									: reward.enabled
										? 'Activo'
										: 'Inactivo'}
							</span>
							<Switch
								aria-label={`Personalizar ${reward.title}`}
								checked={reward.enabled}
								onCheckedChange={(checked) => handleToggle(platform, reward.reward_id, checked)}
							/>
						</div>
					</div>

					<div className='mt-3.5'>
						<h3 className='line-clamp-1 font-display font-semibold text-foreground text-sm'>
							{reward.title}
						</h3>
					</div>
				</div>

				<div className='mt-4'>
					{reward.enabled ? (
						<div className='space-y-1.5'>
							<div className='flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground uppercase tracking-wider'>
								<Sparkles className='size-3 text-primary' />
								<span>Instrucción de reacción para Sandy:</span>
							</div>
							<textarea
								aria-label={`Instrucción para ${reward.title}`}
								value={reward.prompt}
								onChange={(e) => handlePromptChange(platform, reward.reward_id, e.target.value)}
								placeholder={
									platform === 'tiktok'
										? 'Ej.: Agradece las rosas con una rima breve.'
										: 'Ej: Reacciona con sorpresa y agradece efusivamente el apoyo...'
								}
								rows={3}
								className='w-full resize-none rounded-lg border border-border/90 bg-background p-2.5 font-sans text-foreground text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary'
							/>
						</div>
					) : (
						<div className='flex items-center justify-center rounded-lg border border-border/90 border-dashed bg-muted/40 px-3 py-4 text-center font-medium font-sans text-foreground/80 text-xs'>
							{platform === 'tiktok'
								? 'Agradecimiento automático'
								: 'Activa este canje para asignarle una reacción'}
						</div>
					)}
				</div>
				{reward.platform === 'tiktok' && <GiftPreview gift={reward} />}
			</div>
		);
	};

	return (
		<DashboardShell>
			<div
				data-entrance='tabs'
				className='mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8 md:px-6'
			>
				<PageHeader
					tag='Canjes y regalos · Reacciones en vivo'
					title='Recompensas de Stream'
					description='Elige cómo reacciona Sandy a los canjes de Twitch y Kick y a los regalos y eventos sociales de TikTok LIVE.'
				>
					{section === 'gifts' && (
						<Button
							onClick={() => void handleSave()}
							disabled={loading || saving}
							className='flex h-9 items-center gap-2 rounded-lg bg-primary px-4 font-sans font-semibold text-primary-foreground text-xs shadow-xs hover:bg-primary/90 disabled:opacity-50'
						>
							<Save className='size-3.5' />
							<span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
						</Button>
					)}
				</PageHeader>

				{loading ? (
					renderSkeleton()
				) : (
					<Tabs
						onValueChange={(tab) => {
							setSection('gifts');
							if (tab === 'tiktok' && catalog === 'idle') void loadGifts();
						}}
						defaultValue='twitch'
						className='space-y-5'
					>
						<TabsList className='grid w-full max-w-md grid-cols-3 rounded-lg border border-border bg-card p-1'>
							<TabsTrigger
								value='twitch'
								className='flex items-center gap-2 rounded-md font-sans font-semibold text-xs'
							>
								<SiTwitch className='size-3.5 text-[#9146FF]' />
								Twitch
							</TabsTrigger>
							<TabsTrigger
								value='kick'
								className='flex items-center gap-2 rounded-md font-sans font-semibold text-xs'
							>
								<SiKick className='size-3.5 text-[#53FC18]' />
								Kick
							</TabsTrigger>
							<TabsTrigger value='tiktok' className='gap-1 text-xs'>
								<SiTiktok className='size-3.5' />
								TikTok LIVE
							</TabsTrigger>
						</TabsList>

						<TabsContent value='twitch' className='space-y-4'>
							{rewards.twitch.length > 0 ? (
								<div className='grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3'>
									{rewards.twitch.map((reward) => renderRewardCard(reward, 'twitch'))}
								</div>
							) : (
								<div className='flex flex-col items-center justify-center rounded-xl border border-border/70 border-dashed bg-card/40 p-10 text-center'>
									<Gift className='mb-3 size-10 text-muted-foreground/50' />
									<h3 className='font-display font-semibold text-base text-foreground'>
										No se encontraron recompensas de Twitch
									</h3>
									<p className='mt-1 max-w-sm font-sans text-muted-foreground text-xs'>
										Crea recompensas de puntos de canal en tu panel de creador de Twitch y asegúrate
										de tener la cuenta vinculada.
									</p>
								</div>
							)}
						</TabsContent>

						<TabsContent value='kick' className='space-y-4'>
							{rewards.kick.length > 0 ? (
								<div className='grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3'>
									{rewards.kick.map((reward) => renderRewardCard(reward, 'kick'))}
								</div>
							) : (
								<div className='flex flex-col items-center justify-center rounded-xl border border-border/70 border-dashed bg-card/40 p-10 text-center'>
									<Gift className='mb-3 size-10 text-muted-foreground/50' />
									<h3 className='font-display font-semibold text-base text-foreground'>
										No se encontraron recompensas de Kick
									</h3>
									<p className='mt-1 max-w-sm font-sans text-muted-foreground text-xs'>
										Las recompensas en Kick requieren estatus de afiliado y configuración previa en
										tu canal.
									</p>
								</div>
							)}
						</TabsContent>
						<TabsContent value='tiktok'>
							<Tabs
								value={section}
								onValueChange={(value) => {
									setSection(value);
									if (value === 'social') setSocialVisited(true);
								}}
								className='gap-5'
							>
								<TabsList aria-label='TikTok LIVE' variant='line'>
									<TabsTrigger value='gifts'>Regalos</TabsTrigger>
									<TabsTrigger
										value='social'
										disabled={catalog === 'unlinked' || catalog === 'loading' || catalog === 'idle'}
									>
										Eventos sociales
									</TabsTrigger>
								</TabsList>
								<TabsContent value='gifts' className='space-y-4' data-entrance='fade'>
									{catalog === 'loading' && (
										<output aria-label='Cargando regalos' className='block space-y-4'>
											<Skeleton className='h-9 w-full max-w-md rounded-lg' />
											{renderSkeleton(true)}
										</output>
									)}
									{catalog === 'unlinked' && (
										<p>Vincula tu canal de TikTok LIVE en Conexiones para personalizar regalos.</p>
									)}
									{catalog === 'error' && (
										<p role='alert'>No se pudo cargar el catálogo de TikTok.</p>
									)}
									{catalog === 'unavailable' && rewards.tiktok.length > 0 && (
										<p className='text-muted-foreground text-sm'>
											TikTok no devolvió el catálogo. Solo se muestran tus personalizaciones
											guardadas.
										</p>
									)}
									{(catalog === 'ready' || catalog === 'unavailable') && !rewards.tiktok.length && (
										<p>No hay regalos disponibles.</p>
									)}
									{!rewards.tiktok.length &&
										['ready', 'unavailable', 'error'].includes(catalog) && (
											<Button variant='outline' onClick={() => void loadGifts()}>
												Reintentar
											</Button>
										)}
									{catalog === 'ready' && rewards.tiktok.length > 0 && (
										<p className='text-muted-foreground text-sm'>
											Los regalos disponibles pueden variar según el directo. Si desactivas la
											personalización, Sandy volverá al agradecimiento automático.
										</p>
									)}
									{rewards.tiktok.length > 0 && (
										<div className='flex items-center gap-3'>
											<Input
												type='search'
												aria-label='Buscar regalo'
												placeholder='Buscar regalo por nombre'
												value={query}
												onChange={(e) => {
													setQuery(e.target.value);
													setLimit(batchSize);
												}}
												className='max-w-md'
											/>
											<span className='shrink-0 text-muted-foreground text-xs'>
												{matches.length} regalos
											</span>
										</div>
									)}
									{search && !matches.length && <p>No hay regalos con ese nombre.</p>}
									<div className='grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3'>
										{matches.slice(0, limit).map((reward) => renderRewardCard(reward, 'tiktok'))}
									</div>
									{matches.length > limit && (
										<Button variant='outline' onClick={() => setLimit(limit + batchSize)}>
											Mostrar más regalos
										</Button>
									)}
								</TabsContent>
								{socialVisited && (
									<TabsContent
										value='social'
										forceMount
										hidden={section !== 'social'}
										data-entrance='fade'
									>
										<SocialEvents />
									</TabsContent>
								)}
							</Tabs>
						</TabsContent>
					</Tabs>
				)}
			</div>
		</DashboardShell>
	);
}
