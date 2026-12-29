function zero(): uint32 { return 0; }
class A { v: uint32; constructor() { this.v = 9; } @drop end(this: mut<A>): void { this.v = this.v / comptime(zero()); } }
function t(): uint32 { const v = new A(); return v.v; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function first(): uint32 { return comptime(t()) === 3 ? 1 : 2; }
export function next(): uint32 { const m = comptime(t()); return q<m>(); }