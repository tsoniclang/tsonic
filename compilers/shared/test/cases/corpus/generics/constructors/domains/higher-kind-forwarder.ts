import { typefn } from "lang:comptime";

class Box<T> {}
type Apply<F extends typefn<1>, T> = F<T>;
type Make<H extends typefn<[M: typefn<1>, T: _]>> = H<Box, int32>;

function answer(x: Make<Apply>): int32 {
    return 7;
}

export function run(): int32 {
    return answer(new Box<int32>());
}
