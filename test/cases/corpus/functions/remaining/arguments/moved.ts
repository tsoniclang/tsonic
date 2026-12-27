class C { constructor() {} }
function f(...v: Slice<C>): uint32 { return v.count; }
export function run(): uint32 { const c = new C(); return f(move(c), new C()); }