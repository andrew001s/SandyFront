'use client';
import { type ReactNode, createContext, useContext, useState } from 'react';

interface Message {
	type: 'chat' | 'transcription' | 'reaction' | 'system';
	content: string;
	timestamp: string;
}

export type ViewerMessage = {
	type: 'viewer';
	id: string;
	source: 'twitch' | 'tiktok' | 'kick' | 'youtube';
	user: string;
	content: string;
	timestamp: string;
};

interface MessagesContextType {
	viewers: ViewerMessage[];
	messages: Message[];
	addMessage: (message: Message | ViewerMessage) => void;
}

const MessagesContext = createContext<MessagesContextType | undefined>(undefined);
const MAX_MESSAGES = 200;

export function MessagesProvider({ children }: { children: ReactNode }) {
	const [messages, setMessages] = useState<Message[]>([]);

	const [viewers, setViewers] = useState<ViewerMessage[]>([]);
	const addMessage = (message: Message | ViewerMessage) => {
		if (message.type === 'viewer') {
			setViewers((prev) => {
				// SandyCore marca la llegada en UTC antes de moderar. Comparar la cadena
				// conserva los microsegundos que Date descarta.
				const next = prev.slice();
				let at = next.length;
				while (at > 0 && next[at - 1].timestamp > message.timestamp) at--;
				next.splice(at, 0, message);
				return next.slice(-MAX_MESSAGES);
			});
			return;
		}
		setMessages((prev) => [...prev, message].slice(-MAX_MESSAGES));
	};

	return (
		<MessagesContext.Provider value={{ messages, viewers, addMessage }}>
			{children}
		</MessagesContext.Provider>
	);
}

export function useMessages() {
	const context = useContext(MessagesContext);
	if (context === undefined) {
		throw new Error('useMessages must be used within a MessagesProvider');
	}
	return context;
}

export function useLatestViewerId() {
	return useContext(MessagesContext)?.viewers.at(-1)?.id;
}
