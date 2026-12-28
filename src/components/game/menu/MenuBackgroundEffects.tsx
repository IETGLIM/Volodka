import { memo } from 'react';
import { motion } from 'framer-motion';
import { FilmGrain, CinematicBars } from '@/components/game/cinematic';
import { MenuParticles } from '@/components/game/menu/MenuParticles';
import { CanvasMatrixRain } from '@/components/game/shared/CanvasMatrixRain';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import type { MenuScreenFx } from '@/engine/menu/menuFxTier';
import { getMenuParticleCounts } from '@/engine/menu/menuFxTier';
import type { DeviceTier } from '@/hooks/useDeviceTier';
import { POLYHAVEN_MENU_PLATE } from '@/config/polyhavenAssets';

type MenuBackgroundEffectsProps = {
  fx: MenuScreenFx;
  tier: DeviceTier;
  matrixRainEnabled: boolean;
  contentMotion: boolean;
};

function MatrixRainFallback() {
  return null;
}

/**
 * v4.43.0 — редизайн меню: «один визуальный язык» (filmic).
 *
 * Осталось ровно четыре слоя:
 *   1. Фотоплашка (Poly Haven, CC0) + ноир-грейдинг — душа сцены.
 *   2. Плёночное зерно (FilmGrain) — фактура.
 *   3. Единый леттербокс (CinematicBars) — титульная рамка.
 *   4. Одна статичная виньетка + лёгкие частицы.
 *
 * Убрано (см. коммит-лог): жёсткий двойной letterbox z-[60] (конфликтовал
 * с CinematicBars и наезжал на чипы), circuit grid, безусловные scanlines,
 * CRT-sweep, туманные слои, ember/sparkle неон-частицы, dust field,
 * пульсирующая виньетка, ASCII-арт, DataStream, SystemStatus, уголки —
 * «терминальный» язык, конфликтовавший с filmic-серифами титула.
 * Matrix rain сохранён как игровой переключатель (поэтическая тема мира).
 */
export const MenuBackgroundEffects = memo(function MenuBackgroundEffects({
  fx,
  tier,
  matrixRainEnabled,
  contentMotion,
}: MenuBackgroundEffectsProps) {
  const particleCounts = getMenuParticleCounts(tier);

  return (
    <>
      {fx.atmosphericPan ? (
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          {/* Photographic night plate (Poly Haven CC0) + noir grade overlays */}
          <motion.div
            className="absolute inset-0 bg-cover bg-center opacity-[0.14]" data-testid="menu-photographic-plate"
            initial={{ scale: 1.035, x: '-0.25%', y: '0.1%' }}
            animate={contentMotion
              ? { scale: 1.105, x: '0.3%', y: '-0.2%' }
              : { scale: 1.045, x: 0, y: 0 }}
            transition={contentMotion
              ? { duration: 52, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }
              : { duration: 0 }}
            style={{
              backgroundImage: `url(${POLYHAVEN_MENU_PLATE})`,
              filter: 'saturate(0.82) brightness(0.88) contrast(1.05)',
              transformOrigin: 'center center',
            }}
          />
          <div
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 90% 58% at 50% 38%, rgba(20,40,70,0.22) 0%, transparent 70%), linear-gradient(180deg, rgba(2,2,8,0.24) 0%, rgba(10,16,32,0.12) 42%, rgba(18,16,26,0.26) 70%, rgba(5,5,8,0.58) 100%)',
            }}
          />
          <div
            className="absolute inset-0 opacity-30"
            style={{
              background:
                'radial-gradient(ellipse at 50% 115%, rgba(8,12,28,0.72) 0%, transparent 55%), linear-gradient(180deg, rgba(0,0,0,0.26) 0%, transparent 22%, transparent 78%, rgba(0,0,0,0.46) 100%)',
            }}
          />
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            initial={{ opacity: 0.035 }}
            animate={contentMotion ? { opacity: [0.035, 0.12, 0.035] } : { opacity: 0.04 }}
            transition={contentMotion
              ? { duration: 13, ease: 'easeInOut', repeat: Infinity }
              : { duration: 0 }}
            style={{
              background: 'radial-gradient(ellipse 28% 22% at 67% 42%, rgba(114,217,194,0.34) 0%, rgba(114,217,194,0.12) 38%, transparent 78%)',
              mixBlendMode: 'screen',
            }}
          />
          <motion.div
            aria-hidden="true"
            data-testid="menu-amber-practical"
            className="absolute inset-0 pointer-events-none"
            initial={{ opacity: 0.025 }}
            animate={contentMotion ? { opacity: [0.025, 0.085, 0.025] } : { opacity: 0.035 }}
            transition={contentMotion
              ? { duration: 18, ease: 'easeInOut', repeat: Infinity }
              : { duration: 0 }}
            style={{
              background: 'radial-gradient(ellipse 34% 28% at 31% 68%, rgba(222,164,103,0.30) 0%, rgba(222,164,103,0.10) 42%, transparent 78%)',
              mixBlendMode: 'screen',
            }}
          />
        </div>
      ) : null}

      {fx.matrixRain && matrixRainEnabled ? (
        <ErrorBoundary name="menu-matrix-rain" fallback={<MatrixRainFallback />}>
          <CanvasMatrixRain opacity={0.12} charOpacity={0.55} chars="アイウエオカキクケコ0123456789ABCDEF" />
        </ErrorBoundary>
      ) : null}

      {fx.menuParticles ? <MenuParticles counts={{ drift: particleCounts.drift, stream: particleCounts.stream }} /> : null}
      {fx.filmGrain ? <FilmGrain opacity={0.035} zIndex={49} /> : null}

      {/* Единая статичная виньетка */}
      <div
        className="absolute inset-0 pointer-events-none z-[30]"
        style={{ background: 'radial-gradient(ellipse at center, transparent 30%, rgba(0, 0, 0, 0.42) 100%)' }}
        aria-hidden="true"
      />

      {/* Единая система леттербокса — CinematicBars (6vh / min 24px) */}
      {fx.cinematicBars ? <CinematicBars /> : null}
    </>
  );
});
