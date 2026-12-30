import { typefn } from "lang:comptime";

interface Mappable<F extends typefn<1>> {
    map<U>(value: F<U>): F<U>;
}
class Result<T, E> implements Mappable<Result<_, E>> {
    map<U>(value: Result<U, E>): Result<U, E> { return value; }
}
function through<F extends typefn<1>, U>(m: Mappable<F>, value: F<U>): F<U> {
    return m.map<U>(value);
}
function one(x: Result<int32, string>): int32 { return 3; }
function two(x: Result<string, int32>): int32 { return 4; }

export function run(): int32 {
    const a = through<Result<_, string>, int32>(new Result<string, string>(), new Result<int32, string>());
    const b = through<Result<_, int32>, string>(new Result<int32, int32>(), new Result<string, int32>());
    return one(a) + two(b);
}
