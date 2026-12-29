class D<N extends comptime<int32>> { n: int32; constructor() { this.n = 1; } @drop end(this: mut<D<N>>): void { this.n = this.n / comptime(N); } }
function u<N extends comptime<int32>>(b: boolean): uint32 { if (b) return 3; const d = new D<N>(); return 4; }
function q<M extends comptime<uint32>>(): uint32 { return comptime(M); }
export function run(): uint32 { const m: uint32 = comptime(u<0>(true)); return q<m>(); }