class View {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
    return f(move(x));
}
class Pair {
    left: origins<View, a>; right: origins<View, b>;
    constructor(a: owned<View>, b: owned<View>) { this.left = move(a); this.right = move(b); }
}
class Box<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}
function pass(v: owned<Box<Pair>>): Box<Pair> { return move(v); }
function call(v: owned<Box<Pair>>): Box<Pair> { return app(pass, move(v)); }
export function run(x: int32, y: int32): int32 {
    let vx: int8 = int8(x);
    let vy: int8 = int8(y);
    let b: Box<Pair> = call(new Box<Pair>(new Pair(new View(vx), new View(vy))));
    return int32(b.item.left.value) * 10 + int32(b.item.right.value);
}