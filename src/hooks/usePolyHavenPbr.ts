/**
 * Load Poly Haven CC0 PBR map sets with correct color spaces + tiling.
 *
 * Этап 133: загрузка через standalone KTX2-путь (ktx2Textures.ts) — diff/rough/ao
 * приходят как KTX2/Basis (basis-lz, встроенные mip-цепочки, 4 bpp в VRAM),
 * нормали — WebP (решение по измерениям PSNR/размера). При недоступности
 * транскодера весь набор перестраивается по WebP-фолбэку. Suspense-семантика
 * прежняя (drei useTexture → React 19 use()).
 */

import { useEffect, useMemo, use } from 'react';
import { useThree } from '@react-three/fiber';
import { NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import type { ColorSpace } from 'three';
import {
  getPolyHavenFallbackPbrUrls,
  getPolyHavenPbrUrls,
  type PolyHavenMaterialId,
} from '@/config/polyhavenAssets';
import { loadPolyHavenPbrTextureSet } from '@/engine/assets/ktx2Textures';

export interface PolyHavenPbrTextures {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
  aoMap: Texture;
  repeat: number;
}

export function usePolyHavenPbr(
  materialId: PolyHavenMaterialId,
  repeatScale: number | readonly [number, number] = 1,
  maxAnisotropy = 8,
): PolyHavenPbrTextures {
  const gl = useThree((state) => state.gl);

  const urls = useMemo(() => getPolyHavenPbrUrls(materialId), [materialId]);
  const fallbackUrls = useMemo(() => getPolyHavenFallbackPbrUrls(materialId), [materialId]);

  // React 19 use(): промис ОБЯЗАН быть стабильной ссылкой между рендерами.
  // Регрессия этапа 133: use() вызывался с промисом, созданным В ТЕЛЕ рендера
  // (Promise.all-обёртка) — каждая повторная попытка после разрешения получала
  // свежий pending-промис → вечная Suspense-петля, материалы не появлялись
  // вовсе («текстуры не грузятся»). useMemo фиксирует один инстанс промиса на
  // [urls, fallbackUrls, gl]; дедупликация URL-промисов — в ktx2Textures.
  // Фолбэк на WebP зашит внутрь промиса — rejection доходит до ErrorBoundary
  // только при провале ОБЕИХ веток (эквивалент прежнего 404 в useTexture).
  const setPromise = useMemo(
    () => loadPolyHavenPbrTextureSet(urls, fallbackUrls, gl),
    [urls, fallbackUrls, gl],
  );
  const maps = use(setPromise);

  const repeatX = urls.repeat * (typeof repeatScale === 'number' ? repeatScale : repeatScale[0]);
  const repeatY = urls.repeat * (typeof repeatScale === 'number' ? repeatScale : repeatScale[1]);
  const effectiveAnisotropy = Math.max(
    1,
    Math.min(maxAnisotropy, Math.floor(gl.capabilities.getMaxAnisotropy())),
  );

  // v4.33.0 fix (tiling cross-talk): configure CLONES, not the shared cached
  // textures. Загрузчик возвращает ОДИН shared Texture на URL — мутация
  // repeat/wrap/anisotropy на нём ломает ~60 call-site'ов. Texture.clone()
  // в three ≥r151 шарит Source (одна GPU-загрузка; для CompressedTexture
  // Source тоже шарится — повторной распаковки нет), repeat применяется
  // per-material через UV-transform uniform.
  const configured = useMemo(() => {
    const configure = (src: Texture, colorSpace: ColorSpace): Texture => {
      const t = src.clone();
      t.colorSpace = colorSpace;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = effectiveAnisotropy;
      t.repeat.set(repeatX, repeatY);
      return t;
    };

    return {
      map: configure(maps.map, SRGBColorSpace),
      normalMap: configure(maps.normalMap, NoColorSpace),
      roughnessMap: configure(maps.roughnessMap, NoColorSpace),
      aoMap: configure(maps.aoMap, NoColorSpace),
    };
  }, [maps, repeatX, repeatY, effectiveAnisotropy]);

  // Each consumer owns these configured Texture clones. The loader cache
  // retains the source textures; release only the per-consumer clones.
  useEffect(() => () => {
    configured.map.dispose();
    configured.normalMap.dispose();
    configured.roughnessMap.dispose();
    configured.aoMap.dispose();
  }, [configured]);

  // Keep the public repeat value scalar for existing shell / wet-ground consumers.
  // Directional tiling is applied only to the returned per-consumer texture clones.
  return { ...configured, repeat: repeatX };
}
