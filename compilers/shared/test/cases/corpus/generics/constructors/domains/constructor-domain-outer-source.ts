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

function answer(x: Use<int32, Box, Ones>): int32 {
    return 7;
}

export function run(): int32 {
    return answer(new Box<Ones>());
}
