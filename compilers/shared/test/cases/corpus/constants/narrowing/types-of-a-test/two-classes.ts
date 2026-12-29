type Id<T> = T;
class Self<F extends typefn<1>> { data: F<Self<F>> | null; n: uint32; constructor() { this.data = null; this.n = 1; } }
class Other<F extends typefn<1>> { data: F<Other<F>> | null; n: uint32; constructor() { this.data = null; this.n = 1; } }
export function next(): uint32 { const l = new Self<Id>(); return l.n; }
function t(): uint32 { const l = new Other<Id>(); return l.n; }
export function run(): uint32 { return comptime(t()) === 1 ? 1 : 2; }