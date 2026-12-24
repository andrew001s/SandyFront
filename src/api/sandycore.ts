import { backendClient } from '@/api/backendClient';

export async function activateMic() {
	const response = await backendClient.post('/pause');
	return response.data;
}

export async function resumeMic() {
	const response = await backendClient.post('/resume');
	return response.data;
}

export async function start(bot: boolean) {
	const response = await backendClient.get('/start', {
		params: {
			bot,
		},
	});
	return response.data;
}

export async function stop(bot: boolean) {
	const response = await backendClient.get('/stop', {
		params: {
			bot,
		},
	});
	return response.data;
}

export type PlatformStatus = {
	connected: boolean;
	running: boolean;
};

export type TikTokSupervision = {
	phase: 'waiting' | 'connecting' | 'live' | 'retrying' | 'recovering' | 'ended' | 'failed';
	attempt: number;
	retry_after: number | null;
};
export type ServiceStatus = {
	tiktok_supervision?: TikTokSupervision | null;
	user_id: string;
	running: boolean;
	armed: boolean;
	monitor_active: boolean;
	last_known_live: boolean | null;
	last_activity: string | null;
	status: 'active' | 'inactive';
	platforms?: {
		twitch?: PlatformStatus;
		kick?: PlatformStatus;
		youtube?: PlatformStatus;
		tiktok?: PlatformStatus & {
			status: 'linked' | 'unlinked' | 'connecting' | 'connected' | 'offline' | 'error';
		};
	};
};

export async function getServiceStatus() {
	const response = await backendClient.get('/service-status');
	return response.data.service as ServiceStatus;
}

export type RewardConfig = {
	reward_id: string;
	platform: 'twitch' | 'kick';
	title: string;
	cost: number;
	enabled: boolean;
	prompt: string;
	background_color?: string | null;
	image_url?: string | null;
};

export type TikTokGift = Omit<RewardConfig, 'platform' | 'cost'> & {
	platform: 'tiktok';
	cost: number | null;
};
export type StreamReward = RewardConfig | TikTokGift;

export type TikTokCatalog = {
	status: 'ready' | 'unlinked' | 'unavailable';
	gifts: TikTokGift[];
};

export async function getTikTokCatalog(): Promise<TikTokCatalog> {
	return (await backendClient.get<TikTokCatalog>('/rewards/tiktok')).data;
}

export type RewardsResponse = {
	twitch: RewardConfig[];
	kick: RewardConfig[];
};

export async function getRewards(): Promise<RewardsResponse> {
	const response = await backendClient.get('/rewards');
	return response.data;
}

export async function saveRewards(rewards: StreamReward[]): Promise<unknown> {
	const response = await backendClient.post('/rewards', { rewards });
	return response.data;
}

export async function previewGift(
	data: {
		viewer: string;
		gift: string;
		cost: number;
		count: number;
		enabled: boolean;
		prompt: string;
	},
	signal?: AbortSignal,
) {
	const result = await backendClient.post<{ text: string; diamonds: number; intensity: number }>(
		'/rewards/tiktok/preview',
		data,
		{ signal },
	);
	return result.data;
}

type SocialSimulation = { prompt: string } & (
	| { kind: 'follow' | 'share'; viewer: string }
	| { kind: 'like'; milestone: number; multiplier: 1 | 2 | 5 | 10 }
);
export async function previewSocial(data: SocialSimulation, signal: AbortSignal) {
	return (
		await backendClient.post<{ text: string; next_goal?: number }>(
			'/rewards/tiktok/social/preview',
			data,
			{ signal },
		)
	).data;
}
