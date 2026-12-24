import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vadEntry = require.resolve('@ricky0123/vad-web');
const vadDist = dirname(vadEntry);
const vadRequire = createRequire(vadEntry);
const wasmDist = dirname(vadRequire.resolve('onnxruntime-web/wasm'));
const target = resolve(projectRoot, 'public/vad');

await mkdir(target, { recursive: true });

for (const [source, destination] of [
	[resolve(vadDist, 'silero_vad_v5.onnx'), resolve(target, 'silero_vad_v5.onnx')],
	[resolve(vadDist, 'vad.worklet.bundle.min.js'), resolve(target, 'vad.worklet.bundle.min.js')],
	[resolve(wasmDist, 'ort-wasm-simd-threaded.mjs'), resolve(target, 'ort-wasm-simd-threaded.mjs')],
	[
		resolve(wasmDist, 'ort-wasm-simd-threaded.wasm'),
		resolve(target, 'ort-wasm-simd-threaded.wasm'),
	],
]) {
	await copyFile(source, destination);
}
