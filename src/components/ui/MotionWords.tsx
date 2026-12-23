import { Fragment } from 'react';

export function MotionWords({ text, offset = 0 }: { text: string; offset?: number }) {
	return text.split(' ').map((word, index) => (
		<Fragment key={`${index}-${word}`}>
			{index > 0 && ' '}
			<span className='screen-word'>
				<span style={{ animationDelay: `${Math.min(index + offset, 6) * 75}ms` }}>{word}</span>
			</span>
		</Fragment>
	));
}
