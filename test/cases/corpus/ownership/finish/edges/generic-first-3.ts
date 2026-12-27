class K { n: int32; constructor() { this.n = 1; } @finish done(this: owned<K>): void {} }
function h(): void { const k = new K(); return; }
export function f(): void { const k = new K(); h(); return; }