class Leaf implements ImplicitlyCopyable {
    v: int32;
    constructor(v: int32) { this.v = v; }
}
class Wrap0 implements ImplicitlyCopyable {
    left: Leaf | null;
    right: Leaf | null;
    constructor(v: int32) { this.left = new Leaf(v); this.right = null; }
}
class Wrap1 implements ImplicitlyCopyable {
    left: Wrap0 | null;
    right: Wrap0 | null;
    constructor(v: int32) { this.left = new Wrap0(v); this.right = null; }
}
export function run(v: int32): int32 {
    let w: Wrap1 = new Wrap1(v);
    if (w.left === null) return -1;
    let a: Wrap0 = w.left;
    w.left = null;
    if (a.left === null) return -2;
    return a.left.v;
}