async function pau(): Task<int32> { return 1; }
class G { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } @drop end(this: mut<G>): void { this.v = 0; } }
async function f(v: owned<G>): Task<int32> { const n = await pau(); return n; }
function g(x: mut<int32>): void { f(new G(x)); }
export function main(): void {}