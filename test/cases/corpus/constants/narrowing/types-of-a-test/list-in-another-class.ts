type Id<T> = T[];
class Self<F extends typefn<1>> { data: F<Self<F>> | null; n: uint32; constructor() { this.data = null; this.n = 1; } }
class Outer<F extends typefn<1>> { part: Self<F>; n: uint32; constructor() { this.part = new Self<F>(); this.n = 1; } }
function t(): uint32 { const l = new Outer<Id>(); return l.n; }
export function run(): uint32 { return comptime(t()) === 1 ? 1 : 2; }