import { typefn } from "lang:comptime";

class Same2<T, U extends T> {}
type ApplySame<F extends typefn<[A: _, B: A]>> = F<int32, int32>;

function answer(x: ApplySame<Same2>): int32 {
    return 7;
}

export function run(): int32 {
    return answer(new Same2<int32, int32>());
}
