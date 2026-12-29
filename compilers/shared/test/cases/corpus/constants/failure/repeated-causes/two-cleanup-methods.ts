class A { v: uint32; constructor() { this.v = 9; } @drop end(this: mut<A>): void { if (this.v === 9) throw new Error("a"); } }
class B { v: uint32; constructor() { this.v = 9; } @drop end(this: mut<B>): void { if (this.v === 9) throw new Error("b"); } }
function t(): uint32 { const v = new A(); return v.v; }
function s(): uint32 { const v = new B(); return v.v; }
function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(): uint32 { const m = comptime(t()); return q<m>(); }
export function next(): uint32 { const m = comptime(s()); return q<m>(); }