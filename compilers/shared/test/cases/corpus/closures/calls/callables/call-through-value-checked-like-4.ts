class K { k: () => int32; constructor(k: owned<() => int32>) { this.k = move(k); } }
function f(h: K): int32 { return h.k(); }
export function main(): void {}