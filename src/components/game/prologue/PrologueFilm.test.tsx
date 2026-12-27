import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrthographicCamera, PerspectiveCamera as ThreePerspectiveCamera } from 'three';
import {
  applyDirectedCameraFov,
  easeDirectedShotProgress,
  getPrologueCutOpacity,
  shouldBlackoutPrologueCut,
  PrologueFilm,
  PROLOGUE_FILM_CAMERA_SHOT_COUNT,
  PROLOGUE_FILM_DURATION_MS,
  PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS,
  PROLOGUE_FILM_SHOT_COUNT,
} from './PrologueFilm';

vi.mock('@/engine/AudioEngine', () => ({
  audioEngine: { playSfx: vi.fn(), playCinematicSignal: vi.fn(), playDoorKnock: vi.fn() },
}));

vi.mock('@/engine/audio/AmbientEngine', () => ({
  ambientEngine: {
    fadeOutAll: vi.fn(),
    setReverbPreset: vi.fn(),
    play: vi.fn(),
  },
}));

vi.mock('./PrologueNarrationDirectors', () => ({
  PrologueFilmNarrationDirector: () => null,
}));

vi.mock('@/engine/MusicEngine', () => ({
  musicEngine: {
    getIntensityLayer: vi.fn(() => 'exploration'),
    setMusicDuckFactor: vi.fn(),
    setVoiceOverDuckFactor: vi.fn(),
    setIntensityLayer: vi.fn(),
    playSceneMusic: vi.fn(),
  },
}));

import { audioEngine } from '@/engine/AudioEngine';
import { musicEngine } from '@/engine/MusicEngine';

describe('PrologueFilm', () => {
  it('uses clean hard cuts between shots on the same set and blackouts between locations', () => {
    expect(shouldBlackoutPrologueCut('street', 'street')).toBe(false);
    expect(shouldBlackoutPrologueCut('corridor', 'corridor')).toBe(false);
    expect(shouldBlackoutPrologueCut('room', 'room')).toBe(false);
    expect(shouldBlackoutPrologueCut('street', 'corridor')).toBe(true);
    expect(shouldBlackoutPrologueCut('corridor', 'room')).toBe(true);
    expect(shouldBlackoutPrologueCut('room', null)).toBe(true);

    expect(getPrologueCutOpacity('clear', true)).toBe(0);
    expect(getPrologueCutOpacity('closing', false)).toBe(0);
    expect(getPrologueCutOpacity('opening', false)).toBe(0);
    expect(getPrologueCutOpacity('closing', true)).toBe(1);
    expect(getPrologueCutOpacity('opening', true)).toBe(1);
  });

  it('uses shot-specific camera movement profiles for pushes, locked inserts and tracking shots', () => {
    expect(easeDirectedShotProgress(0.5, 'hold')).toBe(0);
    expect(easeDirectedShotProgress(0.5, 'linear')).toBe(0.5);
    expect(easeDirectedShotProgress(0.5, 'ease-in')).toBeLessThan(0.5);
    expect(easeDirectedShotProgress(0.5, 'ease-out')).toBeGreaterThan(0.5);
    expect(easeDirectedShotProgress(0.5, 'cinematic')).toBeCloseTo(0.5);
    expect(easeDirectedShotProgress(Number.NaN, 'ease-out')).toBe(0);
  });

  it('updates only a real Three.js perspective camera without invoking the Drei component as a constructor', () => {
    const perspective = new ThreePerspectiveCamera();
    applyDirectedCameraFov(perspective, 29, true, 0.016);
    expect(perspective.fov).toBe(29);

    const orthographic = new OrthographicCamera();
    const originalZoom = orthographic.zoom;
    expect(() => applyDirectedCameraFov(orthographic, 29, true, 0.016)).not.toThrow();
    expect(orthographic.zoom).toBe(originalZoom);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('plays the complete three-minute twenty-five-shot film in editorial order', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    expect(PROLOGUE_FILM_DURATION_MS).toBe(180_000);
    expect(PROLOGUE_FILM_SHOT_COUNT).toBe(25);
    expect(PROLOGUE_FILM_CAMERA_SHOT_COUNT).toBe(PROLOGUE_FILM_SHOT_COUNT);
    render(<PrologueFilm onComplete={onComplete} reducedMotion />);

    const beats = [
      "В 06:47 город исчез из сети.",
      "Один экран продолжал светиться.",
      "Свет гас не по районам. По этажам.",
      "Ни один светофор не сменил сигнал.",
      "Последний пакет пришёл из дома №14.",
      "На шестом этаже никто не ждал гостей.",
      "Камера не видела, кто поднялся по лестнице.",
      "Из-под двери потянулся свет.",
      "На столе лежало сообщение без отправителя.",
      "Бумага была ещё тёплой.",
      "Володька сидел перед тремя мониторами.",
      "Монитор включился раньше него.",
      "Отправитель: Володька. Подпись совпала.",
      "Цифровой отпечаток был подлинным.",
      "Время отправки — завтрашнее утро.",
      "Монитор показывал комнату на три секунды вперёд.",
      "Кадр изменился. Время — нет.",
      "В пустой комнате появился второй силуэт.",
      "За его спиной стоял второй Володька.",
      "Один сидел. Второй стоял.",
      "Настоящий Володька не пошевелился.",
      "Камера отметила движение за его спиной.",
      "На экране вспыхнуло: «Не оборачивайся».",
      "И тут постучали. Изнутри комнаты.",
      "Три удара. Ответа не последовало.",
    ];

    expect(screen.getByText(beats[0], { exact: true })).toBeInTheDocument();
    for (let index = 1; index < beats.length; index += 1) {
      act(() => {
        vi.advanceTimersByTime(PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS);
        // Reduced-motion advances through a zero-delay transition timer after
        // the shot timer; advance one tick so React observes the next scene.
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByText(beats[index], { exact: true })).toBeInTheDocument();
      if (index === 12) {
        expect(audioEngine.playSfx).toHaveBeenCalledWith('notify');
        expect(audioEngine.playCinematicSignal).toHaveBeenLastCalledWith('first');
      }
      if (index === 14) expect(audioEngine.playCinematicSignal).toHaveBeenLastCalledWith('repeat');
      if (index === 14) expect(audioEngine.playSfx).toHaveBeenCalledTimes(2);
      if (index === 22) {
        expect(audioEngine.playSfx).toHaveBeenCalledTimes(3);
        expect(audioEngine.playCinematicSignal).toHaveBeenLastCalledWith('final');
      }
      expect(onComplete).not.toHaveBeenCalled();
    }

    expect(audioEngine.playDoorKnock).toHaveBeenNthCalledWith(1, 0.62);
    expect(audioEngine.playDoorKnock).toHaveBeenNthCalledWith(2, 0.78);
    expect(audioEngine.playDoorKnock).toHaveBeenNthCalledWith(3, 1);
    expect(audioEngine.playDoorKnock).toHaveBeenCalledTimes(3);
    act(() => {
      vi.advanceTimersByTime(PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS);
      // The final shot schedules its completion handoff at zero delay.
      vi.advanceTimersByTime(1);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(vi.mocked(musicEngine.playSceneMusic).mock.calls.map(([sceneId]) => sceneId)).toEqual([
      'street_night',
      'volodka_corridor',
      'volodka_room',
    ]);
  });

  it('lets the viewer advance one shot with Space and screen clicks', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<PrologueFilm onComplete={onComplete} reducedMotion />);

    expect(screen.getByText(/В 06:47 город исчез из сети/)).toBeInTheDocument();
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' });
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText(/Один экран продолжал светиться/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('prologue-film'));
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText('Свет гас не по районам. По этажам.', { exact: true })).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('locks click and Space skipping during a trailer capture', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<PrologueFilm onComplete={onComplete} reducedMotion captureMode />);

    const film = screen.getByTestId('prologue-film');
    fireEvent.click(film);
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' });
    act(() => vi.advanceTimersByTime(1));

    expect(screen.getByText(/В 06:47 город исчез из сети/)).toBeInTheDocument();
    expect(screen.queryByText(/ДАЛЕЕ · ПРОБЕЛ/)).not.toBeInTheDocument();
    expect(screen.queryByText(/VOLODKA/)).not.toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('hands music to the room score when the film is skipped before the room shots', () => {
    const view = render(<PrologueFilm onComplete={vi.fn()} reducedMotion />);
    expect(musicEngine.playSceneMusic).toHaveBeenLastCalledWith('street_night');

    view.unmount();

    expect(musicEngine.playSceneMusic).toHaveBeenLastCalledWith('volodka_room');
    expect(musicEngine.setMusicDuckFactor).toHaveBeenLastCalledWith(1, 1.0);
  });
});
