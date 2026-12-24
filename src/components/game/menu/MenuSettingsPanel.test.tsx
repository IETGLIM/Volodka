import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuSettingsPanel } from '@/components/game/menu/MenuSettingsPanel';
import { GRAPHICS_SETTINGS_KEY } from '@/engine/graphics/qualityPresets';
import {
  resetDefaultAccessibilityManager,
  initAccessibilitySettings,
} from '@/engine/accessibility/accessibilitySettings';

const audioSettingsMock = vi.hoisted(() => ({
  snapshot: {
    musicVolume: 0.7,
    sfxVolume: 0.8,
    ambientVolume: 0.6,
    voiceVolume: 0.9,
    musicEnabled: true,
    muted: false,
  },
  persist: vi.fn(),
}));

vi.mock('@/engine/audio/AudioSettings', () => ({
  AUDIO_SETTINGS_CHANGED: 'volodka:audio-settings-changed',
  readAudioSettings: () => ({ ...audioSettingsMock.snapshot }),
  persistAndApplyVolume: (key: string, value: number) => audioSettingsMock.persist(key, value),
}));

vi.mock('@/engine/AudioEngine', () => ({
  audioEngine: { playSfx: vi.fn() },
}));

vi.mock('@/engine/menu/menuPresentation', () => ({
  safePlayMenuSfx: vi.fn(),
}));

describe('MenuSettingsPanel (compact mode of unified settings)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDefaultAccessibilityManager();
    initAccessibilitySettings();
    audioSettingsMock.persist.mockClear();
    audioSettingsMock.snapshot = {
      musicVolume: 0.7,
      sfxVolume: 0.8,
      ambientVolume: 0.6,
      voiceVolume: 0.9,
      musicEnabled: true,
      muted: false,
    };
  });

  afterEach(() => {
    localStorage.clear();
    resetDefaultAccessibilityManager();
  });

  it('exposes independent music, effects, ambience and voice volume controls', () => {
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={vi.fn()} onClose={vi.fn()} />,
    );

    expect(screen.getByRole('slider', { name: 'Музыка' })).toHaveValue('70');
    expect(screen.getByRole('slider', { name: 'Звуковые эффекты' })).toHaveValue('80');
    expect(screen.getByRole('slider', { name: 'Окружение' })).toHaveValue('60');
    expect(screen.getByRole('slider', { name: 'Голос и реплики' })).toHaveValue('90');
  });

  it('updates voice independently of the effects level', () => {
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={vi.fn()} onClose={vi.fn()} />,
    );

    fireEvent.change(screen.getByRole('slider', { name: 'Голос и реплики' }), {
      target: { value: '42' },
    });

    expect(audioSettingsMock.persist).toHaveBeenCalledWith('voice', 42);
    expect(screen.getByRole('slider', { name: 'Голос и реплики' })).toHaveValue('42');
    expect(screen.getByRole('slider', { name: 'Звуковые эффекты' })).toHaveValue('80');
  });

  it('renders graphics quality presets in the main menu', () => {
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={vi.fn()} onClose={vi.fn()} />,
    );

    const group = screen.getByRole('group', { name: 'Качество графики' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Авто' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Низкое' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Высокое' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ультра' })).toBeInTheDocument();
  });

  it('persists a manual quality preset before the game starts', async () => {
    const user = userEvent.setup();
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={vi.fn()} onClose={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'Высокое' }));

    expect(localStorage.getItem(GRAPHICS_SETTINGS_KEY)).toBe('high');
    expect(screen.getByRole('button', { name: 'Высокое' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows personalization switches with switch semantics', () => {
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={vi.fn()} onClose={vi.fn()} />,
    );

    expect(screen.getByRole('switch', { name: 'Музыка' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Нуар-режим' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Матричный дождь' })).toBeInTheDocument();
  });

  it('forwards music toggle to the menu state', async () => {
    const onToggleMusic = vi.fn();
    const user = userEvent.setup();
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={onToggleMusic} onClose={vi.fn()} />,
    );

    await user.click(screen.getByRole('switch', { name: 'Музыка' }));
    expect(onToggleMusic).toHaveBeenCalledOnce();
  });

  it('closes via the close button', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <MenuSettingsPanel musicEnabled onToggleMusic={vi.fn()} onClose={onClose} />,
    );

    await user.click(screen.getByRole('button', { name: 'Закрыть настройки' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
