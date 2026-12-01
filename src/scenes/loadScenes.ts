import type Phaser from 'phaser';

const pending = new WeakMap<Phaser.Game, Promise<void>>();

export function loadScenes(game: Phaser.Game): Promise<void> {
  let loading = pending.get(game);
  if (!loading) {
    loading = import('./lazyScenes').then(({ registerLazyScenes }) => registerLazyScenes(game)).catch((error: unknown) => {
      pending.delete(game);
      throw error;
    });
    pending.set(game, loading);
  }
  return loading;
}