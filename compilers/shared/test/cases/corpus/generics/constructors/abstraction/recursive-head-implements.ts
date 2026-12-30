import { typefn } from "lang:comptime";

interface Mappable<F extends typefn<1>, T> {
    map<U>(f: (x: T) => origins<U, never>): origins<F<U>, never>;
}

class Result<T, E> implements Mappable<Result<_, E>, T> {
    item: origins<T, item>;
    constructor(item: owned<T>) {
        this.item = move(item);
    }
    map<U>(f: (x: T) => origins<U, never>): origins<Result<U, E>, never> {
        return new Result<U, E>(f(this.item));
    }
}

function count<F extends typefn<1>, T>(x: F<T>): int32 {
    return 7;
}

export function run(): int32 {
    const result = new Result<int32, string>(7);
    return count<Result<_, string>, int32>(result);
}
