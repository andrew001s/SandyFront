export async function createLocalSpeechDetector(
	onSpeechStart: () => void,
	onSpeechEnd?: (audio: Float32Array) => void,
	onVADMisfire?: () => void,
) {
	const { MicVAD } = await import('@ricky0123/vad-web');
	return MicVAD.new({
		model: 'v5',
		processorType: 'AudioWorklet',
		baseAssetPath: '/vad/',
		onnxWASMBasePath: '/vad/',
		// Acepta palabras cortas y voz más suave. El mínimo predeterminado (400 ms)
		// descartaba segmentos válidos y provocaba "VAD misfire" al hablar.
		positiveSpeechThreshold: 0.25,
		negativeSpeechThreshold: 0.2,
		minSpeechMs: 240,
		// La voz se detecta localmente con un hilo de audio dedicado. Una sola
		// hebra wasm evita requerir SharedArrayBuffer y aislamiento cross-origin.
		ortConfig: (ort) => {
			ort.env.wasm.numThreads = 1;
			ort.env.logLevel = 'error';
		},
		onVADMisfire,
		onSpeechStart,
		onSpeechEnd,
	});
}
