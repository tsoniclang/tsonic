import { typefn } from "lang:comptime";

interface Pure<F extends typefn<1>> {
    pure<U>(this: void, x: U): F<U>;
}

class Box<T> implements Pure<Box> {
    count: int32;
    constructor() {
        this.count = 7;
    }
    static pure<U>(x: U): Box<U> {
        return new Box<U>();
    }
}

function inner<F extends typefn<1, Pure<F>>>(x: int32): F<int32> {
    return F.pure(x);
}

function lift<F extends typefn<1, Pure<F>>>(x: int32): F<int32> {
    return inner<F>(x);
}

export function run(): int32 {
    const value: Box<int32> = lift<Box>(3);
    return value.count;
}
