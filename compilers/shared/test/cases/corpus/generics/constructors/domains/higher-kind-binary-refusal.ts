import { typefn } from "lang:comptime";

class Box<T> {}
class Pair<A, B> {}
type Apply<F extends typefn<1>, T> = F<T>;
type Make<H extends typefn<[M: typefn<1>, T: _]>> = H<Box, int32>;

type Bad = Make<Pair>;

export function run(): int32 {
    return 7;
}
