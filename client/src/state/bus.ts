import type { ServerMsg } from '@lr/shared';

export type FxMsg = Extract<ServerMsg, { t: 'fx' }>;

type Listener = (fx: FxMsg) => void;
const listeners = new Set<Listener>();

/** Transient effects (sounds, ripples) that do not belong in React state. */
export const fxBus = {
  on(fn: Listener) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  emit(fx: FxMsg) {
    listeners.forEach((fn) => fn(fx));
  },
};
