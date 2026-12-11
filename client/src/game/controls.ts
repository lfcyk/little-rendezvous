import { INTERACT_RANGE, itemWorld, type ItemDef, type Vec2 } from '@lr/shared';
import { rt } from './runtime.ts';

/** item id -> performance.now() of the last "that's not yours" wobble */
export const wobbles = new Map<string, number>();

export function walkTo(p: Vec2) {
  rt.target = { x: p.x, z: p.z };
  rt.pendingInteract = null;
  rt.tap = { x: p.x, z: p.z };
  rt.tapAt = performance.now();
  rt.lastInputAt = performance.now();
}

/** Walk over to a piece; touch it on arrival if it is yours. */
export function approachItem(item: ItemDef, mine: boolean, interactive: boolean) {
  const w = itemWorld(item);
  const dx = rt.local.x - w.x;
  const dz = rt.local.z - w.z;
  const d = Math.hypot(dx, dz) || 1;
  const close = d <= INTERACT_RANGE - 0.4;
  rt.lastInputAt = performance.now();
  if (!mine || !interactive) {
    wobbles.set(item.id, performance.now());
    if (!close) rt.target = { x: w.x + (dx / d) * 1.5, z: w.z + (dz / d) * 1.5 };
    rt.pendingInteract = null;
    return false;
  }
  rt.pendingInteract = item.id;
  rt.target = close ? null : { x: w.x + (dx / d) * 1.4, z: w.z + (dz / d) * 1.4 };
  return true;
}
