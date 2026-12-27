class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function f(): void { let r = new R(1); let k = move((): void => { r = new R(2); }); let j = move((): void => { k(); }); j(); }
export function main(): void {}