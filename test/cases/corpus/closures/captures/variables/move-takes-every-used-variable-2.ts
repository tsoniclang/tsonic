class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function f(): void { let r = new R(1); const k = move((): void => { const s: borrow<R> = r; }); r = new R(2); k(); }
export function main(): void {}