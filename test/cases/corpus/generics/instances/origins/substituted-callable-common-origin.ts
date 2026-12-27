function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
    return f(move(x));
}
type Reader = () => int8;
function pass(v: owned<Reader>): Reader { return move(v); }
function call(y: int8): Reader { return app(pass, (): int8 => y); }
export function run(y: int32): int32 {
    let arg: int8 = int8(y);
    let f: Reader = call(arg);
    return int32(f());
}