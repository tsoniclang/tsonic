import { typefn } from "lang:comptime";

interface Source<T> {
    next(): T;
}
class Box<T> {}
class Ones implements Source<int32> {
    next(): int32 {
        return 1;
    }
}

type Use<E, F extends typefn<[X: Source<E>]>, S extends Source<E>> = F<S>;

type Bad = Use<string, Box, Ones>;

export function run(): int32 {
    return 7;
}
