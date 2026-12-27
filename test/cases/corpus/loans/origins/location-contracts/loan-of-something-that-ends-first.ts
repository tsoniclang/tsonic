class V { readonly n: borrow<int32>; constructor(n: int32) { this.n = n; } }
function put(v: mut<V>): void { const y: int32 = 3; v = new V(y); }
export function run(): int32 { const x: int32 = 4; let v = new V(x); put(v); return v.n; }