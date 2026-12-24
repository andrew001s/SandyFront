export type Limits = Record<'free' | 'plus', { total: number; viewer: number; recall: number }>;

// Valores predeterminados de SandyCore (app/domain/long_memory.py).
const defaults: Limits = {
	free: { total: 50, viewer: 3, recall: 3 },
	plus: { total: 500, viewer: 15, recall: 5 },
};

export function MemoryPlans({ plans }: { plans?: Limits }) {
	const { free, plus } = plans ?? defaults;
	const groups = [
		{
			title: 'Límites de memoria',
			rows: [
				['Total por cuenta', free.total, plus.total, undefined],
				['Por espectador', free.viewer, plus.viewer, undefined],
				['Recuerdos usados por respuesta', free.recall, plus.recall, undefined],
			],
		},
		{
			title: 'Aprendizaje automático',
			rows: [
				[
					'Preferencias explícitas, eventos y peticiones',
					'Sí',
					'Sí',
					'«Mi juego favorito es Zelda»',
				],
				['Gustos expresados de forma natural', 'No', 'Sí', '«Me encanta Zelda»'],
				['Compromisos del streamer', 'No', 'Sí', '«Mañana vamos a jugar Zelda»'],
			],
		},
	] as const;
	return (
		<div className='@container'>
			<table
				aria-label='Comparación de memoria por plan'
				className='w-full table-fixed text-left @md:text-sm text-xs tabular-nums'
			>
				{!plans && (
					<caption className='caption-bottom pt-3 text-left text-muted-foreground text-xs'>
						Límites predeterminados. Los de tu cuenta pueden variar.
					</caption>
				)}
				<thead>
					<tr className='border-border border-b'>
						<th scope='col' className='py-2 font-medium'>
							Memoria por plan
						</th>
						<th scope='col' className='w-[21%] text-center font-medium'>
							Sandy Free
						</th>
						<th scope='col' className='w-[21%] text-center font-semibold text-primary'>
							Sandy Plus
						</th>
					</tr>
				</thead>
				{groups.map(({ title, rows }) => (
					<tbody key={title} className='divide-y divide-border/60'>
						<tr>
							<th scope='rowgroup' colSpan={3} className='pt-5 pb-2 font-semibold'>
								{title}
							</th>
						</tr>
						{rows.map(([label, basic, premium, example]) => (
							<tr key={label}>
								<th scope='row' className='py-3 pr-2 font-medium'>
									{label}
									{example && (
										<span className='mt-1 block font-normal text-muted-foreground text-xs leading-relaxed'>
											{example}
										</span>
									)}
								</th>
								<td
									className={basic === 'No' ? 'text-center text-muted-foreground' : 'text-center'}
								>
									{basic}
								</td>
								<td className='text-center font-semibold text-foreground'>{premium}</td>
							</tr>
						))}
					</tbody>
				))}
			</table>
		</div>
	);
}
