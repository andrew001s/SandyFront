'use client';

import { sendOverlayTransfer } from '@/lib/overlayRealtime';
import { avatar2dManager } from './avatar2dManager';
import { loadSavedLivlivModel, saveLivlivModel } from './livlivStorage';

let operation = 0;
let stagedFile: File | null = null;

export function stageLivlivFile(file: File): void {
	stagedFile = file;
}
export function takeStagedLivlivFile(): File | null {
	const file = stagedFile;
	stagedFile = null;
	return file;
}

async function transfer(name: string, blob: Blob) {
	sendOverlayTransfer(
		'sandy_avatar2d_sync',
		`livliv-${name}-${blob.size}`,
		{ kind: 'livliv-model', name },
		await blob.arrayBuffer(),
	);
}

export async function saveLoadedLivlivModel(file: File, modelName: string): Promise<void> {
	const current = ++operation;
	await saveLivlivModel(file, file.name);
	if (current !== operation) return;
	avatar2dManager.setLivlivModel(modelName);
	void transfer(file.name, file).catch((error) =>
		console.error('No se pudo sincronizar el modelo LivLiv:', error),
	);
}

export async function restoreSavedLivlivModel(broadcast = true): Promise<void> {
	const saved = await loadSavedLivlivModel();
	if (!saved) return;
	avatar2dManager.setLivlivModel(saved.name.replace(/\.livliv$/i, ''), broadcast);
}

export async function sendSavedLivlivModelToOverlay(): Promise<void> {
	const saved = await loadSavedLivlivModel();
	if (saved) await transfer(saved.name, saved.blob);
}

export async function applyTransferredLivlivModel(
	name: string,
	buffer: ArrayBuffer,
): Promise<void> {
	++operation;
	const file = new File([buffer], name, { type: 'application/zip' });
	try {
		await saveLivlivModel(file, name);
	} catch {
		/* Sigue disponible en memoria durante esta sesión. */
	}
	avatar2dManager.setLivlivModel(name.replace(/\.livliv$/i, ''), false);
	window.dispatchEvent(new CustomEvent('sandy:livliv-load', { detail: file }));
}
