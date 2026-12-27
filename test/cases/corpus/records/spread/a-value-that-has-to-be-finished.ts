class F { n: int32; constructor() { this.n = 1; } @finish close(this: owned<F>): void {} }
export function run(): void { const p = { f: new F(), n: 1 }; const q = { ...move(p), f: 2 }; }