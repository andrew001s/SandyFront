'use client';
import { createContext, useCallback, useContext, useLayoutEffect, useRef } from 'react';

type Direction = 'forward' | 'back' | 'exit';
type Transition = (direction: Direction, navigate: () => unknown) => Promise<void>;
export const StepMotionContext = createContext<Transition>(async (_direction, navigate) => {
	await navigate();
});
export const useStepTransition = () => useContext(StepMotionContext);

const enter = 'cubic-bezier(0.4, 0, 0.2, 1)';
const leave = 'cubic-bezier(0.455, 0.03, 0.515, 0.955)';

function canAnimate(node: HTMLElement) {
	return (
		typeof node.animate === 'function' &&
		!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
	);
}

function deck(panel: HTMLElement) {
	const cards = Array.from(panel.querySelectorAll<HTMLElement>('[data-motion-card]'));
	const columns = cards.filter((card) => card.offsetTop === cards[0].offsetTop).length;
	return cards.map((card, i) => ({
		card,
		offset: (i % columns) - (columns - 1) / 2,
		row: Math.floor(i / columns),
	}));
}

function reveal(panel: HTMLElement, back: boolean) {
	const animations: Animation[] = [];
	const sign = back ? -1 : 1;
	function show(element: Element, transform: string, delay: number, duration = 650) {
		animations.push(
			element.animate(
				[
					{ opacity: 0, transform },
					{ opacity: 1, transform: 'none' },
				],
				{
					duration,
					delay,
					easing: enter,
					fill: 'backwards',
				},
			),
		);
	}
	const cards = deck(panel);
	panel.querySelectorAll('[data-motion-word]').forEach((word, index) => {
		show(word, `translateY(${sign * 105}%)`, Math.min(index, 6) * 75);
	});
	const description = panel.querySelector('[data-motion-description]');
	if (description) show(description, 'translateY(8px)', 200, 450);
	for (const { card, offset, row } of cards) {
		const delay = 175 + Math.abs(offset) * 100 + row * 100;
		const origin = `translateX(${-offset * 90}%) translateY(${sign * 24}px) rotate(${offset * 6}deg)`;
		show(card, `${origin} scale(0.95)`, delay);
		const art = card.querySelector('[data-motion-art]');
		if (art) show(art, 'translateY(18%) scale(0.95)', delay + 150);
		const copy = card.querySelector('[data-motion-copy]');
		if (copy) show(copy, 'translateY(8px)', delay + 225, 400);
	}
	const portrait = panel.querySelector('[data-motion-portrait] img');
	if (portrait) show(portrait, 'translateY(12%) scale(0.95)', 150);
	panel.querySelectorAll('[data-motion-row], [data-motion-fields] > *').forEach((row, index) => {
		show(row, `translateX(${sign * 24}px)`, 125 + Math.min(index, 5) * 75, 450);
	});
	for (const el of panel.querySelectorAll(
		'[data-motion-frame] > :not(:first-child), [data-motion-hint]',
	)) {
		if (!el.querySelector('[data-motion-card],[data-motion-row],[data-motion-fields]'))
			show(el, 'translateY(12px)', 275, 450);
	}
	return animations;
}

export function useStepMotion(stepId: string | number | undefined) {
	const panel = useRef<HTMLDivElement>(null);
	const direction = useRef<Direction>('forward');
	const leaving = useRef(false);
	const active = useRef<Animation[]>([]);
	useLayoutEffect(() => {
		const node = panel.current;
		if (!node || stepId === undefined) return;
		node.inert = false;
		if (canAnimate(node)) active.current = reveal(node, direction.current === 'back');
		return () => {
			for (const animation of active.current) animation.cancel();
			active.current = [];
		};
	}, [stepId]);

	const transition = useCallback<Transition>(async (way, navigate) => {
		const node = panel.current;
		if (!node || leaving.current) return;
		leaving.current = true;
		direction.current = way;
		const exits: Animation[] = [];
		try {
			if (canAnimate(node)) {
				const sign = way === 'back' ? 1 : -1;
				const cards = deck(node);
				node.inert = true;
				for (const { card, offset } of cards) {
					exits.push(
						card.animate(
							[
								{
									opacity: 0,
									transform: `translateX(${-offset * 75}%) translateY(16px) rotate(${-offset * 6}deg) scale(0.95)`,
								},
							],
							{ duration: 300, fill: 'forwards', easing: leave },
						),
					);
				}
				for (const target of node.querySelectorAll(
					'[data-motion-word], [data-motion-description], [data-motion-frame] > :not(:first-child), [data-motion-hint]',
				)) {
					if (target.querySelector('[data-motion-card]')) continue;
					const transform = target.hasAttribute('data-motion-word')
						? `translateY(${sign * 105}%)`
						: `translateY(${sign * 12}px) scale(0.98)`;
					exits.push(
						target.animate([{ opacity: 0, transform }], {
							duration: 250,
							fill: 'forwards',
							easing: leave,
						}),
					);
				}
				active.current.push(...exits);
				await Promise.allSettled(exits.map((animation) => animation.finished));
				if (!node.isConnected || !node.inert) return;
			}
			await navigate();
		} finally {
			leaving.current = false;
			for (const animation of exits) animation.cancel();
			node.inert = false;
		}
	}, []);
	return { panel, transition };
}
