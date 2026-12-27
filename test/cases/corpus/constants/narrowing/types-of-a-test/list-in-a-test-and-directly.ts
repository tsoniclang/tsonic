type Id<T> = T[];
class Self<F extends typefn<1>> { data: F<Self<F>> | null; n: uint32; constructor() { this.data = null; this.n = 1; } }
function t(): uint32 { const l = new Self<Id>(); return l.n; }
export function run(): uint32 { return comptime(t()) === 1 ? 1 : 2; }
export function then(): uint32 { const l = new Self<Id>(); return l.n; }