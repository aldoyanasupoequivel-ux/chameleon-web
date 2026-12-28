import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LandingView } from '../src/modules/landing/landing.view.tsx';

function renderLanding(onSkinChange = vi.fn()) {
  return render(
    <MemoryRouter>
      <LandingView onSkinChange={onSkinChange} />
    </MemoryRouter>,
  );
}

describe('Minimalist Chameleon Landing (HU-04)', () => {
  it('renders the idle SVG chameleon mascot, text input, and voice button', () => {
    renderLanding();
    expect(screen.getByRole('img', { name: /chameleon ready for input/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/describe what you need/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start voice dictation/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate interface/i })).toBeDisabled();
  });

  it('transitions from idle to active emergency canvas when an urgent prompt is submitted', async () => {
    const onSkinChange = vi.fn();
    renderLanding(onSkinChange);

    const input = screen.getByLabelText(/describe what you need/i);
    fireEvent.change(input, {
      target: { value: 'The first floor is flooded and there are loose electrical cables' },
    });
    fireEvent.click(screen.getByRole('button', { name: /generate interface/i }));

    await waitFor(
      () => {
        expect(screen.getByText(/live & interactive/i)).toBeInTheDocument();
        const iframe = document.querySelector('iframe');
        expect(iframe).toBeInTheDocument();
        expect(iframe?.getAttribute('sandbox')).toBe('allow-scripts allow-downloads allow-forms');
        expect(iframe?.getAttribute('sandbox')).not.toContain('allow-same-origin');
      },
      { timeout: 3000 },
    );
    expect(onSkinChange).toHaveBeenCalledWith('emergency');
  });

  it('shifts the interactive chameleon color when tapped', () => {
    renderLanding();
    const mascotButton = screen.getByRole('button', { name: /shift chameleon color/i });
    const body = mascotButton.querySelector('path[fill]');
    const before = body?.getAttribute('fill');
    fireEvent.click(mascotButton);
    expect(body?.getAttribute('fill')).not.toBe(before);
  });

  it('opens the voice permission dialog and shows graceful fallback when speech API is unavailable', () => {
    renderLanding();
    fireEvent.click(screen.getByRole('button', { name: /start voice dictation/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/voice dictation is not supported/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /continue typing/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
