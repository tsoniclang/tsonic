class K { k: () => int32; constructor(k: owned<() => int32>) { this.k = move(k); } }
function f(): void { let n = 1; const h = new K((): int32 => { n = 2; return 1; }); }
export function main(): void {}