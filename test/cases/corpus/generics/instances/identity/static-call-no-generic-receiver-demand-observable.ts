class Q<T> { static show(n: int32): int32 { return n + 7; } }
class V<U> {
    constructor() {}
    f(x: U, n: int32): int32 { return (Q).show(n); }
}
export function run(n: int32): int32 {
    let v: V<boolean> = new V<boolean>();
    return v.f(true, n);
}