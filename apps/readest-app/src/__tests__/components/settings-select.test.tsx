import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import SettingsSelect from '@/components/settings/primitives/SettingsSelect';

afterEach(cleanup);

const options = [
  { value: 'fr', label: 'Français' },
  { value: 'ia', label: 'IA (traduction naturelle)' },
];

describe('the choice of a settings row', () => {
  test('is as wide as what is chosen, not as its longest option', () => {
    const { container } = render(
      <SettingsSelect value='fr' options={options} onChange={vi.fn()} ariaLabel='Vers' />,
    );
    // The text gives the width; the phone's own list lies over it.
    expect(container.querySelector('span')!.textContent).toBe('Français');
    expect(screen.getByRole('combobox', { name: 'Vers' }).className).toContain('absolute');
  });

  test('still opens and changes as any list', () => {
    const changed = vi.fn();
    render(
      <SettingsSelect
        value='fr'
        options={options}
        onChange={(e) => changed(e.target.value)}
        ariaLabel='Vers'
      />,
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Vers' }), { target: { value: 'ia' } });
    expect(changed).toHaveBeenCalledWith('ia');
  });
});
