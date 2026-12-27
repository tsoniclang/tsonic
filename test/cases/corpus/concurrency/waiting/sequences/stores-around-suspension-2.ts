async function pau(): Task<int32> { return 1; }
class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
async function f(): Task<int32> { let v = new V(1, 2); await pau(); v = new V(3, 4); return 1; }
export function main(): void {}