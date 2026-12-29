
class View {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
    return f(move(x));
}
        type Reader = () => int8;
        function pass(v: owned<Reader>): Reader { return move(v); }
        function call(y: int8): Reader { return app(pass, (): int8 => y); }
    export function main(): void {}