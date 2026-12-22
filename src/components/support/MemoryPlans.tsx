export type Limits = Record<'free' | 'plus', { total: number; viewer: number; recall: number }>;
export function MemoryPlans({ plans }: { plans?: Limits }) {
	return (
		<div className='space-y-2'>
			<table className='w-full text-left text-xs tabular-nums'>
				<thead>
					<tr className='border-border border-b'>
						<th className='py-2 font-medium'>Memoria por cuenta</th>
						<th className='text-center font-medium'>Sandy Free</th>
						<th className='text-center font-semibold text-primary'>Sandy Plus</th>
					</tr>
				</thead>
				<tbody>
					{plans &&
						(
							[
								['total', 'Recuerdos en total'],
								['viewer', 'Por espectador'],
								['recall', 'Por respuesta'],
							] as const
						).map(([key, title]) => (
							<tr key={key}>
								<th className='py-1.5 font-normal text-muted-foreground'>{title}</th>
								<td className='text-center'>{plans.free[key]}</td>
								<td className='text-center font-medium text-primary'>{plans.plus[key]}</td>
							</tr>
						))}
					<tr>
						<th className='py-1.5 font-normal text-muted-foreground'>Aprendizaje automático</th>
						<td className='text-center'>Básico</td>
						<td className='text-center font-medium text-primary'>Ampliado</td>
					</tr>
				</tbody>
			</table>
			<p className='text-muted-foreground text-xs leading-relaxed'>
				Ambos planes reconocen preferencias, eventos y peticiones como «Recuerda que…». Plus también
				detecta gustos en lenguaje cotidiano y compromisos.
			</p>
		</div>
	);
}
