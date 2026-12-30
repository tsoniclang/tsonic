import { typefn } from "lang:comptime";

class Pair<A, B> {}
function see<F extends typefn<1>, X>(x: F<X>): int32 {
    return 7;
}

export function run(): int32 {
    return see(new Pair<int32, string>());
}
