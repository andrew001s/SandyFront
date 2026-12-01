'use client';

const DB_NAME = 'sandy_live2d_db';
const STORE_NAME = 'models';
const MODEL_KEY = 'active_livliv_model';

export interface SavedLivlivModel {
	name: string;
	blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		if (!window.indexedDB) return reject(new Error('IndexedDB no está disponible.'));
		const request = window.indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => {
			if (!request.result.objectStoreNames.contains(STORE_NAME))
				request.result.createObjectStore(STORE_NAME);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

export async function saveLivlivModel(file: Blob, name: string): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		tx.objectStore(STORE_NAME).put({ name, blob: file }, MODEL_KEY);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	db.close();
}

export async function loadSavedLivlivModel(): Promise<SavedLivlivModel | null> {
	try {
		const db = await openDb();
		const result = await new Promise<SavedLivlivModel | null>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readonly');
			const request = tx.objectStore(STORE_NAME).get(MODEL_KEY);
			tx.oncomplete = () => resolve((request.result as SavedLivlivModel | undefined) ?? null);
			tx.onerror = () => reject(tx.error);
		});
		db.close();
		return result;
	} catch {
		return null;
	}
}
