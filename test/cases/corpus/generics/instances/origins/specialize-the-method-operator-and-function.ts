class Box<T extends ImplicitlyCopyable> {
    value: T;
    constructor(value: T) { this.value = value; }
    run<U>(x: U, op: (arg: U) => U): origins<U, x> { return op(x); }
    static [operators.add]<A extends ImplicitlyCopyable>(b: Box<A>, op: (arg: A) => A): origins<A, b> { return op(b.value); }
}
function next(x: int8): int8 { return x + 1; }
export function run(): int32 {
    const box = new Box<int8>(4);
    const m = box.run(int8(2), next);
    const a = box + next;
    return 100 * int32(m) + 10 * int32(a) + int32(next(7));
}