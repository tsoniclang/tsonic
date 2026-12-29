class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function f(k: mut<() => void>): void { let r = new R(1); k = move((): void => { r = new R(2); }); }
export function main(): void {}