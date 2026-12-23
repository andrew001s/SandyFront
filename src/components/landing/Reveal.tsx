'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

type RevealProps = {
	children: ReactNode;
	className?: string;
	delay?: number;
	y?: number;
	amount?: number;
};

export function Reveal({ children, className, delay = 0, y = 24, amount = 0.2 }: RevealProps) {
	const reduced = useReducedMotion();
	return (
		<motion.div
			className={className}
			initial={reduced ? false : { opacity: 0, y }}
			whileInView={{ opacity: 1, y: 0 }}
			viewport={{ once: true, amount }}
			transition={{
				duration: reduced ? 0 : 0.65,
				delay: reduced ? 0 : delay,
				ease: [0.4, 0, 0.2, 1],
			}}
		>
			{children}
		</motion.div>
	);
}
