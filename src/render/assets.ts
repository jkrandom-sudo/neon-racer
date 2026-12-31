import { THEMES } from '../core/themes';
import type { SpriteKind, ThemeId } from '../core/types';
import { buildBackdrop, type Backdrop } from './backdrop';
import { getCarFrame, getCarFrames } from './carSprites';
import { buildScenery, type SpriteImage } from './scenery';

export interface WorldAssets {
  backdrop: Backdrop;
  scenery: Record<SpriteKind, SpriteImage>;
  carFrame(model: number, color: number, yaw: number): HTMLCanvasElement;
  carFrames(model: number, color: number, yawIndex: number): HTMLCanvasElement;
}

const cache = new Map<ThemeId, WorldAssets>();

export function getWorldAssets(id: ThemeId): WorldAssets {
  let assets = cache.get(id);
  if (!assets) {
    const theme = THEMES[id];
    assets = {
      backdrop: buildBackdrop(theme),
      scenery: buildScenery(theme),
      carFrame: getCarFrame,
      carFrames: (model, color, yaw) => getCarFrames(model, color)[yaw],
    };
    cache.set(id, assets);
  }
  return assets;
}
