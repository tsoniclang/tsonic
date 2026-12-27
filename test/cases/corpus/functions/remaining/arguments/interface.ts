interface Sum { sum(...v: Slice<int32>): int32; }
class A implements Sum { constructor() {} sum(...v: Slice<int32>): int32 { return v[0]; } }
function f<S extends Sum>(s: S): int32 { return s.sum(7, 8); }
export function run(): int32 { const s: Sum = new A(); return f(new A()) * 10 + s.sum(5); }