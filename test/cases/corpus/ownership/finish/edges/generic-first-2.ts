class K { n: int32; constructor() { this.n = 1; } @finish done(this: owned<K>): void {} }
function g<T>(v: owned<T>): void { const k = new K(); return; }
export function f(): void { const k = new K(); g(3); return; }