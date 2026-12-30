import { typefn } from "lang:comptime";

interface Mappable<F extends typefn<1>, T> {}
class Result<T, E> implements Mappable<Result, T> {}

export function run(): int32 {
    return 7;
}
