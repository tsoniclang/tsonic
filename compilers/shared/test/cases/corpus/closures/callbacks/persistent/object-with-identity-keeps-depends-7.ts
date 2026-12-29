@reference
class Keep { k: () => int32; constructor(k: owned<() => int32>) { this.k = move(k); } }
function f(k: owned<() => int32>): void { const q = new Keep(move(k)); }
export function main(): void {}