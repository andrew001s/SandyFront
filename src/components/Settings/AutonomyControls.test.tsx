import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { AutonomyControls, type Smart } from './AutonomyControls';
function Panel() {
	const [value, set] = useState<Smart>({});
	return <AutonomyControls value={value} update={set} />;
}
function toggle(name: string) {
	fireEvent.click(screen.getByRole('switch', { name }));
}
function open() {
	render(<Panel />);
	toggle('Conversaciones autónomas');
}
it('39 despliega controles al activar', () => {
	render(<Panel />);
	expect(screen.queryByText('Tiempos')).toBeNull();
	toggle('Conversaciones autónomas');
	expect(screen.getByText('Tiempos')).toBeVisible();
});
it('40 Silencio mínimo', () => {
	open();
	const range = screen.getByRole('slider', { name: 'Silencio mínimo' });
	expect(range).toHaveAttribute('min', '15');
	expect(range).toHaveAttribute('max', '600');
	fireEvent.change(range, { target: { value: '35' } });
	expect(range).toHaveValue('35');
});
it('41 Espera entre intervenciones', () => {
	open();
	const range = screen.getByRole('slider', { name: 'Espera entre intervenciones' });
	expect(range).toHaveAttribute('min', '1');
	expect(range).toHaveAttribute('max', '30');
	fireEvent.change(range, { target: { value: '12' } });
	expect(range).toHaveValue('12');
});
it('42 Intervenciones sin respuesta', () => {
	open();
	const range = screen.getByRole('slider', { name: 'Intervenciones sin respuesta' });
	expect(range).toHaveAttribute('min', '1');
	expect(range).toHaveAttribute('max', '3');
	fireEvent.change(range, { target: { value: '2' } });
	expect(range).toHaveValue('2');
});
it('43 desactiva iniciativa', () => {
	open();
	toggle('Respetar iniciativa del personaje');
	expect(
		screen.getByRole('switch', { name: 'Respetar iniciativa del personaje' }),
	).not.toBeChecked();
});
it('44 selecciona motivos', () => {
	open();
	for (const name of [
		'Silencio del directo',
		'Conversaciones anteriores',
		'Temas pendientes',
		'Nuevos temas',
	]) {
		toggle(name);
		expect(screen.getByRole('switch', { name })).not.toBeChecked();
	}
});

it('no ofrece comentarios posteriores aunque la cuenta tenga eventos guardados', () => {
	render(
		<AutonomyControls
			value={{ autonomy: true, options: { events: true, triggers: ['raid'] } }}
			update={() => undefined}
		/>,
	);
	expect(screen.queryByText('Acontecimientos recientes')).toBeNull();
	expect(screen.queryByText('Eventos para comentar después')).toBeNull();
	expect(screen.queryByText('Raids')).toBeNull();
});

it('47 restablece todos los controles', () => {
	open();

	fireEvent.change(screen.getByLabelText('Silencio mínimo'), { target: { value: '20' } });
	fireEvent.click(screen.getByText('Restablecer valores'));
	expect(screen.getByLabelText('Silencio mínimo')).toHaveValue('90');
	expect(screen.queryByText('Raids')).toBeNull();
});

it('48 ofrece los mismos controles a Free y Plus', () => {
	for (const plan of ['free', 'plus']) {
		const value = { plan, autonomy: true };
		const view = render(<AutonomyControls value={value} update={() => undefined} />);
		expect(screen.getAllByRole('slider')).toHaveLength(3);
		expect(screen.getByText('Nuevos temas')).toBeVisible();
		view.unmount();
	}
});
