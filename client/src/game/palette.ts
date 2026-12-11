import type { Role } from '@lr/shared';

export const ROLE_COLOR: Record<Role, string> = { A: '#f6a183', B: '#8e9cf0' };
export const ROLE_GLOW: Record<Role, string> = { A: '#ffb899', B: '#a9b5ff' };
export const ROLE_SOFT: Record<Role, string> = { A: '#fbd3c1', B: '#cfd5fb' };

export const PAL = {
  top: '#f4ebdf',
  topCenter: '#fbeadb',
  rim: '#e7d6c8',
  rock: '#b9a2d4',
  rockDark: '#9a82bd',
  pearl: '#fffaf3',
  gold: '#f7d28a',
  light: '#fff3d6',
  sea: '#f2d3d8',
  fog: '#f5d8c6',
  skyTop: '#9fb4ea',
  skyHorizon: '#fbd9c2',
  celebrateTop: '#c7b2ef',
  celebrateHorizon: '#ffe2b8',
};

/** Pieces that belong to nobody (rocks, floor buttons, driven gates) are gold. */
export const NEUTRAL = { color: '#e8c27a', glow: '#ffdf9e', soft: '#f5e8d0' };
export const colorOf = (owner?: Role) => (owner ? ROLE_COLOR[owner] : NEUTRAL.color);
export const glowOf = (owner?: Role) => (owner ? ROLE_GLOW[owner] : NEUTRAL.glow);
export const softOf = (owner?: Role) => (owner ? ROLE_SOFT[owner] : NEUTRAL.soft);
