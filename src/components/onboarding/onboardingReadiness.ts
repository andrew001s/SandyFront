import type { OnboardingFlowData } from './onboarding.types';

export function voiceSignature(data: OnboardingFlowData) {
	const value = JSON.stringify([
		data.ttsProvider ?? 'edge_tts',
		data.ttsProvider === 'fish_audio'
			? [data.voiceId, data.fishAudioKey]
			: data.ttsProvider === 'local_tts'
				? data.localTts
				: data.edgeTts,
	]);
	let fingerprint = 0;
	for (const character of value)
		fingerprint = (Math.imul(fingerprint, 31) + character.charCodeAt(0)) | 0;
	return fingerprint.toString(16);
}

function chatSummary(data: OnboardingFlowData) {
	const channels = [
		['Twitch', data.twitchConnected],
		['Kick', data.kickConnected],
		['YouTube', data.youtubeConnected],
	] as const;
	if (data.tiktokLinked === undefined && channels.every(([, connected]) => connected === undefined))
		return 'Sin conexión comprobada';
	return [
		...channels.map(
			([label, connected]) =>
				`${label} · ${connected ? 'Conectado' : connected === false ? 'Sin conectar' : 'Sin comprobar'}`,
		),
		`TikTok LIVE · ${
			data.tiktokLinked
				? 'Canal vinculado'
				: data.tiktokLinked === false
					? 'Sin vincular'
					: 'Sin comprobar'
		}`,
	].join('\n');
}

export function onboardingReadiness(data: OnboardingFlowData) {
	const ai =
		data.aiProvider === 'local'
			? Boolean(data.localApiUrl?.trim())
			: data.aiProvider === 'openrouter'
				? Boolean(data.openrouterApiKey?.trim())
				: Boolean(data.geminiApiKey?.trim());
	const voice =
		data.ttsProvider === 'edge_tts' ||
		(data.ttsProvider === 'local_tts'
			? Boolean(data.localTts?.baseUrl?.trim() && data.localTts.voice.trim())
			: Boolean(data.fishAudioKey?.trim() && data.voiceId?.trim()));
	const [responses, voiceRow, microphone, avatar, chat] = [
		{
			step: 'ai',
			label: 'Respuestas de IA',
			status: ai ? 'Datos completos, sin probar' : 'Faltan datos',
		},
		{
			step: 'voice',
			label: 'Voz de Sandy',
			status:
				voice && data.voiceTestSignature === voiceSignature(data)
					? 'Prueba de voz realizada'
					: voice
						? 'Configurada, sin probar'
						: 'Faltan datos',
		},
		{
			step: 'speech',
			label: 'Hablar con Sandy',
			status:
				data.sttProvider === 'browser'
					? 'Navegador elegido, falta probar el micrófono'
					: data.sttProvider === 'azure' && data.azureSpeechKey?.trim() && data.azureRegion
						? 'Datos completos, sin probar'
						: 'Decidir después',
		},
		{
			step: 'vtube-studio',
			label: 'Avatar',
			status: data.avatarMode
				? `${{ pngtuber: 'PNGTuber', live2d: 'Live2D', livliv: 'LivLiv', vrm: 'VRM' }[data.avatarMode]} elegido, se prepara en el estudio`
				: 'Elegir en el estudio',
		},
		{
			step: 'connections',
			label: 'Chat del directo',
			status: chatSummary(data),
		},
	];
	if (data.path === 'avatar')
		return [
			avatar,
			{
				step: 'controls',
				label: 'Controles',
				status: data.control
					? `${{ camera: 'Cámara', mic: 'Micrófono', keys: 'Atajos' }[data.control]} · Activar en el estudio`
					: 'Elegir en el estudio',
			},
		];
	if (data.path === 'ai')
		return [
			avatar,
			{
				step: 'sandy-core',
				label: 'Personalidad',
				status: data.personaProfile?.name || 'Personalizar en el estudio',
			},
			responses,
			voiceRow,
			microphone,
			chat,
		];
	return [responses, voiceRow, microphone, avatar, chat];
}
