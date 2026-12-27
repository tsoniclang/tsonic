class View {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
    return f(move(x));
}
function ok(y: int8): int32 {
    let v: View = app((v) => move(v), new View(y));
    return int32(v.value);
}
export function run(y: int32): int32 {
    return ok(int8(y)) + 1;
}