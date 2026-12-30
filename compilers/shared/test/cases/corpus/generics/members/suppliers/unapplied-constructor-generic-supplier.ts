import { typefn } from "lang:comptime";
interface Monad<F extends typefn<1>, T> {
    pure<U>(this: void, value: U): F<U>;
}
class Option<T> implements Monad<Option, T> {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    static pure<U>(value: U): Option<U> {
        return new Option<U>(42);
    }
}
function lift<F extends typefn<[T: _], Monad<F, T>>>(value: int32): F<int32> {
    return F.pure(value);
}
export function run(): int32 {
    const result = lift<Option>(41);
    return result.n;
}
