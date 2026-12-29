@reference
class Keep { k: () => int32; constructor(k: owned<() => int32>) { this.k = move(k); } }
function g(k: owned<() => int32>): void { const q = new Keep(move(k)); }
function f(n: int32): void { g(() => n); }
export function main(): void {}