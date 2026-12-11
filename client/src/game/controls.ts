import { INTERACT_RANGE, itemWorld, pushDir, type ItemDef, type PuzzleState, type Vec2 } from '@lr/shared';
import { rt } from './runtime.ts';

/** item id -> performance.now() of the last "that won't move for you" wobble */
export const wobbles = new Map<string, number>();
/** signal id -> performance.now() when its wire should pulse (a hint of what drives what) */
export const pulses = new Map<string, number>();

export function walkTo(p: Vec2) {
  rt.target = { x: p.x, z: p.z };
  rt.pendingInteract = null;
  rt.pendingStance = null;
  rt.tap = { x: p.x, z: p.z };
  rt.tapAt = performance.now();
  rt.lastInputAt = performance.now();
}

/**
 * Walk over to a piece and use it on arrival. Rocks are pushed away from
 * wherever you approach them; owned pieces only respond to their owner.
 * Returns false if the piece won't respond to you.
 */
export function approachItem(item: ItemDef, mine: boolean, interactive: boolean, s: PuzzleState): boolean {
  const w = itemWorld(item, s);
  const dx = rt.local.x - w.x;
  const dz = rt.local.z - w.z;
  const d = Math.hypot(dx, dz) || 1;
  rt.lastInputAt = performance.now();
  rt.pendingStance = null;

  if (item.kind === 'rock' && interactive) {
    const dir = pushDir(rt.local, w) ?? [1, 0];
    const stance = { x: w.x - dir[0] * 1.35, z: w.z - dir[1] * 1.35 };
    rt.pendingInteract = item.id;
    rt.pendingStance = stance;
    rt.target = Math.hypot(stance.x - rt.local.x, stance.z - rt.local.z) < 0.3 ? null : stance;
    return true;
  }

  const close = d <= INTERACT_RANGE - 0.4;
  if (!mine || !interactive) {
    wobbles.set(item.id, performance.now());
    if (item.signal) pulses.set(item.signal, performance.now());
    if (!close) rt.target = { x: w.x + (dx / d) * 1.5, z: w.z + (dz / d) * 1.5 };
    rt.pendingInteract = null;
    return false;
  }
  rt.pendingInteract = item.id;
  rt.target = close ? null : { x: w.x + (dx / d) * 1.4, z: w.z + (dz / d) * 1.4 };
  return true;
}
