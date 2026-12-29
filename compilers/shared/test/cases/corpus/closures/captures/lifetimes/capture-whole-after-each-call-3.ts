class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function bad(r: owned<R>): void { throw new Error("a"); }
function f(): void { let r = new R(1); let k = move((): void => { bad(move(r)); r = new R(2); }); }
export function main(): void {}