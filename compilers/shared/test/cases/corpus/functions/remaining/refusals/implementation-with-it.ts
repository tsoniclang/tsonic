interface Sum { sum(v: Slice<int32>): int32; }
class A implements Sum { constructor() {} sum(...v: Slice<int32>): int32 { return v[0]; } }