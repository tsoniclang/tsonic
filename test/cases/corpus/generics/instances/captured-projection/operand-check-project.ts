type A = { a: int32 };
type B = { b: int32 };
function f<T extends ImplicitlyCopyable>(given: T): int32 {
    let x = given;
    let r = 0;
    (() => { if (has<B>(x)) r = x.b; else r = 4; })();
    return r;
}
export function run(): int32 { return f<A | B>({ a: 1 }) * 10 + f<A | B>({ b: 3 }); }