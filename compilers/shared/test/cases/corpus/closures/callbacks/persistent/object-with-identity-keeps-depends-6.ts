@reference
class Keep { k: () => int32; constructor(k: owned<() => int32>) { this.k = move(k); } }
function f(): void { let n = 1; const q = new Keep(move(() => n)); }
export function main(): void {}