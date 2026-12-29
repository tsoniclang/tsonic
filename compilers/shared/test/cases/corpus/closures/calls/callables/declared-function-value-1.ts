function see(n: int32): void {}
function h(n: int32): int32 { return n; }
function f(): void { const k: (n: int32) => int32 = h; see(k(1)); const j = h; see(j(2)); }
export function main(): void {}