import { typefn } from "lang:comptime";
class Pair<A, B> {}
function see<F extends typefn<1>, X>(v: F<X>): int32 {
    return 12;
}
export function run(): int32 {
    return see<Pair<_, string>, int32>(new Pair<int32, string>());
}
