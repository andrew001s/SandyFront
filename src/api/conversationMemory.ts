import { backendClient } from '@/api/backendClient';

export type ConversationMemoryResponse = {
	enabled: boolean;
	entries: string[];
};

export async function getConversationMemory(token?: string | null) {
	const response = await backendClient.get<ConversationMemoryResponse>('/ai/memory', {
		headers: token ? { Authorization: `Bearer ${token}` } : undefined,
	});
	return response.data;
}

export async function clearConversationMemory(token?: string | null) {
	const response = await backendClient.delete<{ deleted: number }>('/ai/memory', {
		headers: token ? { Authorization: `Bearer ${token}` } : undefined,
	});
	return response.data;
}
