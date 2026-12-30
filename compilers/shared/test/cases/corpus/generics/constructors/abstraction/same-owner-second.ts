import { typefn } from "lang:comptime";

interface Mappable<F extends typefn<1>> {
    map<U>(value: owned<F<U>>): origins<F<U>, value>;
}
class Result<T, E> implements Mappable<Result<_, E>> {
    map<U>(value: owned<Result<U, E>>): origins<Result<U, E>, value> { return move(value); }
}
function through<F extends typefn<1>, U, M extends Mappable<F>>(m: M, value: owned<F<U>>): origins<F<U>, value> {
    return m.map<U>(move(value));
}
function one(x: Result<int32, string>): int32 { return 3; }
function two(x: Result<string, int32>): int32 { return 4; }

export function run(): int32 {
    const a = through<Result<_, string>, int32, Result<string, string>>(new Result<string, string>(), new Result<int32, string>());
    const b = through<Result<_, int32>, string, Result<int32, int32>>(new Result<int32, int32>(), new Result<string, int32>());
    return one(a) + two(b);
}
