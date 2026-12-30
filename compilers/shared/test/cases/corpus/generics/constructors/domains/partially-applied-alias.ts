import { typefn } from "lang:comptime";

class Pair<A, B> {}
type WithText<X> = Pair<X, string>;

function keep<F extends typefn<1>, X>(x: F<X>): int32 {
    return 7;
}

export function run(): int32 {
    const pair = new Pair<int32, string>();
    return keep<WithText, int32>(pair);
}
