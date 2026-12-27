type Left<T> = (x: T, y: T) => borrow<T, x>;
type Right<T> = (x: T, y: T) => borrow<T, y>;
function a<T extends ImplicitlyCopyable>(fn: Left<T> | Right<T>, x: T, y: T): origins<T, x | y> {
    if (is<Left<T>>(fn)) return fn(x, y);
    return fn(x, y);
}
function b<T extends ImplicitlyCopyable>(fn: Right<T> | Left<T>, x: T, y: T): origins<T, x | y> {
    if (is<Right<T>>(fn)) return fn(x, y);
    return fn(x, y);
}
function first(x: int32, y: int32): borrow<int32, x> { return x; }
function last(x: int32, y: int32): borrow<int32, y> { return y; }
export function run(): int32 { return 10 * a(first, 3, 7) + b(last, 3, 7); }