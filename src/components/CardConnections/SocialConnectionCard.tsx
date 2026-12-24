'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { BsMoonStarsFill } from 'react-icons/bs';
import { ClipLoader } from 'react-spinners';

type SocialConnectionCardProps = {
	name: string;
	fallbackTitle?: string;
	statusLabel: string;
	connected: boolean;
	isLoading?: boolean;
	isPrincipal?: boolean;
	isBusy?: boolean;
	avatarSrc?: string | null;
	avatarAlt: string;
	fallbackSrc?: string;
	platformIcon?: ReactNode;
	connectLabel: string;
	disconnectLabel: string;
	onConnect: () => void;
	onDisconnect: () => void;
	connectDisabled?: boolean;
	connectButtonClassName?: string;
	disconnectButtonClassName?: string;
	avatarClassName?: string;
	disconnectedDescription?: ReactNode;
	children?: ReactNode;
	statusPrefix?: string;
};

export const SocialConnectionCard = ({
	name,
	fallbackTitle,
	statusLabel,
	connected,
	isLoading = false,
	isPrincipal = true,
	isBusy = false,
	avatarSrc,
	avatarAlt,
	fallbackSrc = '/icons/default.png',
	platformIcon,
	connectLabel,
	disconnectLabel,
	onConnect,
	onDisconnect,
	connectDisabled = false,
	avatarClassName,
	children,
	statusPrefix,
}: SocialConnectionCardProps) => {
	return (
		<ConnectionFrame
			connected={connected}
			name={
				connected ? name : (fallbackTitle ?? (isPrincipal ? 'Cuenta de Emisión' : 'Cuenta de Bot'))
			}
			statusLabel={connected ? statusLabel : 'No autenticado'}
			statusPrefix={statusPrefix}
			badge={connected ? 'ONLINE' : 'DESCONECTADO'}
			avatar={
				<Avatar
					className={cn(
						'size-12 shrink-0 rounded-xl border border-border shadow-xs',
						avatarClassName,
					)}
				>
					{avatarSrc ? (
						<>
							<AvatarImage
								src={avatarSrc}
								alt={avatarAlt}
								referrerPolicy='no-referrer'
								className='size-full object-cover'
							/>
							<AvatarFallback className='rounded-xl bg-background'>
								<Image
									src={fallbackSrc}
									alt='Default Icon'
									width={48}
									height={48}
									className='size-full object-cover p-1'
								/>
							</AvatarFallback>
						</>
					) : connected ? (
						<AvatarFallback className='rounded-xl bg-background'>
							<Image
								src={fallbackSrc}
								alt='Default Icon'
								width={48}
								height={48}
								className='size-full object-cover p-1'
							/>
						</AvatarFallback>
					) : (
						<AvatarFallback className='rounded-xl bg-background'>
							{platformIcon ?? (
								<Image
									src={fallbackSrc}
									alt='Default Icon'
									width={48}
									height={48}
									className='size-full object-cover p-1'
								/>
							)}
						</AvatarFallback>
					)}
				</Avatar>
			}
		>
			{!connected ? (
				<Button
					onClick={() => void onConnect()}
					disabled={isLoading || connectDisabled}
					className='h-9 w-full rounded-lg bg-primary font-sans font-semibold text-primary-foreground text-xs shadow-xs transition-all hover:bg-primary/90'
				>
					{isLoading ? (
						<div className='flex items-center justify-center gap-2'>
							<span>Conectando</span>
							<ClipLoader color='currentColor' size={14} />
						</div>
					) : (
						<span>{connectLabel}</span>
					)}
				</Button>
			) : (
				<>
					<Button
						onClick={() => void onDisconnect()}
						disabled={isBusy}
						variant='outline'
						className='h-9 w-full rounded-lg border-border font-medium font-sans text-muted-foreground text-xs hover:bg-muted/50 hover:text-foreground'
					>
						{isBusy ? (
							<div className='flex items-center justify-center gap-2'>
								<span>Procesando</span>
								<ClipLoader color='currentColor' size={14} />
							</div>
						) : (
							<span>{disconnectLabel}</span>
						)}
					</Button>
					{children}
				</>
			)}
		</ConnectionFrame>
	);
};

export function ConnectionFrame({
	connected,
	name,
	statusLabel,
	statusPrefix,
	badge,
	avatar,
	children,
}: Pick<
	SocialConnectionCardProps,
	'connected' | 'name' | 'statusLabel' | 'statusPrefix' | 'children'
> & { badge: string; avatar: ReactNode }) {
	return (
		<div
			className={cn(
				'relative flex h-full flex-col justify-between overflow-hidden rounded-xl border p-4 shadow-xs transition-all duration-200 sm:p-4.5',
				connected ? 'border-primary/40 bg-card' : 'border-border bg-card hover:border-primary/30',
			)}
		>
			{/* Marca de agua celestial */}
			<div className='-right-3 -top-3 pointer-events-none absolute opacity-10'>
				<BsMoonStarsFill size={56} className='text-primary' />
			</div>

			<div>
				<div className='flex flex-wrap items-start justify-between gap-3'>
					<div className='flex min-w-0 items-center gap-3'>
						{avatar}

						<div className='min-w-0 flex-1'>
							<h3 className='truncate font-display font-semibold text-foreground text-sm sm:text-base'>
								{name}
							</h3>
							<div className='mt-0.5 flex items-center gap-1.5'>
								<span
									className={cn(
										'size-1.5 rounded-full',
										connected ? 'animate-pulse bg-emerald-400' : 'bg-muted-foreground/60',
									)}
								/>
								<span className='font-mono text-[11px] text-muted-foreground'>
									{statusPrefix ? `${statusPrefix}: ` : ''}
									<span
										className={cn(
											connected ? 'font-medium text-emerald-400' : 'text-muted-foreground',
										)}
									>
										{statusLabel}
									</span>
								</span>
							</div>
						</div>
					</div>

					<span
						className={cn(
							'shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider',
							connected
								? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
								: 'border-border bg-background text-muted-foreground',
						)}
					>
						{badge}
					</span>
				</div>
			</div>

			<div className='mt-4 space-y-2.5'>{children}</div>
		</div>
	);
}
