class A { constructor(x: int32[m]) {} }
function made(): uint32 { const a = new A([1]); return 1; }
const m: uint32 = made();