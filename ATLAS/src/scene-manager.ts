export interface SpatialScene {
  activate(): void;
  deactivate(): void;
  dispose(): void;
}

type Factories<Scenes> = { [K in keyof Scenes]: () => Scenes[K] };

/** Owns scene instances. The host retains ownership of the shared renderer. */
export class SceneManager<Scenes extends Record<keyof Scenes, SpatialScene>> {
  private readonly instances: Partial<Scenes> = Object.create(null);
  private current?: keyof Scenes;
  private disposed = false;

  constructor(private readonly factories: Factories<Scenes>) {}

  get active(): keyof Scenes | undefined {
    return this.current;
  }

  prepare<K extends keyof Scenes>(key: K): Scenes[K] {
    if (this.disposed) throw new Error("Scene manager is disposed.");
    return (this.instances[key] ??= this.factories[key]());
  }

  activate<K extends keyof Scenes>(key: K): Scenes[K] {
    const next = this.prepare(key);
    const previousKey = this.current;
    if (previousKey === key) return next;
    const previous = previousKey === undefined ? undefined : this.instances[previousKey];
    previous?.deactivate();
    this.current = key;
    try {
      next.activate();
    } catch (error) {
      this.current = undefined;
      // Activation may have already moved the canvas or attached input.
      const failures = [error];
      try { next.deactivate(); } catch (cleanupError) { failures.push(cleanupError); }
      if (previous && previousKey !== undefined) {
        this.current = previousKey;
        try {
          previous.activate();
        } catch (restoreError) {
          this.current = undefined;
          failures.push(restoreError);
        }
      }
      if (failures.length > 1) throw new AggregateError(failures, "Scene switch and recovery failed.");
      throw error;
    }
    return next;
  }

  release(key: keyof Scenes): void {
    const scene = this.instances[key];
    if (!scene) return;
    delete this.instances[key];
    const wasActive = this.current === key;
    if (wasActive) this.current = undefined;
    try {
      if (wasActive) scene.deactivate();
    } finally {
      // A closing viewer may request release again from its dispose callback.
      scene.dispose();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const failures: unknown[] = [];
    // Release the active canvas and its inputs before disposing other scenes.
    const keys = new Set(Reflect.ownKeys(this.instances) as (keyof Scenes)[]);
    if (this.current !== undefined) {
      keys.delete(this.current);
      try { this.release(this.current); } catch (error) { failures.push(error); }
    }
    for (const key of keys) {
      try { this.release(key); } catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, "Scene disposal failed.");
  }
}
