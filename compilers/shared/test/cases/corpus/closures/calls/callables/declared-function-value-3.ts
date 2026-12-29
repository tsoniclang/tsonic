function h(n: int32): int32 { return n; }
function g(k: mut<(n: int32) => int32>): void { }
function f(): void { g(h); }
export function main(): void {}