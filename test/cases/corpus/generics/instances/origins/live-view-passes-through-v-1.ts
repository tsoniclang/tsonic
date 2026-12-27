
class View {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
    return f(move(x));
}function pass(v: owned<View>): View { return move(v); }function ok(y: int8): View { return app((v) => move(v), new View(y)); }export function main(): void {}