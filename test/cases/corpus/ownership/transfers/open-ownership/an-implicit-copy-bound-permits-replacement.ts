function replace<T extends ImplicitlyCopyable>(a: mut<T>, b: T): void { a = b; }
function discard<T extends ImplicitlyCopyable>(x: owned<T>): void {}
export function run(n: int32): int32 {
    let x: int32 = n;
    replace(x, n + 2);
    discard(x);
    return x;
}