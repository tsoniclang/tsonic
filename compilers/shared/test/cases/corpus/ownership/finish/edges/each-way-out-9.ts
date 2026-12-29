class K { n: int32; constructor() { this.n = 1; } @finish done(this: owned<K>): void {} }
function g(): void { throw new Error("a"); }
export function f(b: boolean): void { const k = new K(); g(); }