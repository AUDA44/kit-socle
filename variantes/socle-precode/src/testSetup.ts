/**
 * Préparation commune des tests Vitest, volontairement légère (chargée avant chaque fichier de test).
 * Un test qui a besoin du registre complet (routes, menu, droits, collections) importe `@/testRegistre` en tête.
 */

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class implements ResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}

    observe(target: Element): void {
      const entry: ResizeObserverEntry = {
        target,
        contentRect: new DOMRect(0, 0, 800, 256),
        borderBoxSize: [],
        contentBoxSize: [],
        devicePixelContentBoxSize: [],
      };
      this.callback([entry], this);
    }

    unobserve(): void {}
    disconnect(): void {}
  };
}
