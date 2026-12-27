class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(): void { new Shared<int32>(true); new Shared<P>(1); new Shared<void>(1); }
export function main(): void {}