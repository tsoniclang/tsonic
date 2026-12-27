class View {
    value: borrow<int32, x>;
    constructor(x: int32) { this.value = x; }
}
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> { return f(move(x)); }
function pass(v: owned<View>): View { return move(v); }
export function named(y: int32): int32 {
    const view = app(pass, new View(y));
    return view.value;
}
export function arrow(y: int32): int32 {
    const view = app((v) => move(v), new View(y));
    return view.value;
}