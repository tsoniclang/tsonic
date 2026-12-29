class View { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
export function view(x: int32): origins<View, x> { return new View(x); }
export function read(x: int32): int32 { return view(x).n; }