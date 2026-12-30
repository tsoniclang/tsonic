import { typefn } from "lang:comptime";
import { Clone } from "lang:capabilities";

type Fixed<X> = int32;
type Both<F extends typefn<1, Clone>, T> = F<T>;

type Good = Both<Fixed, int32>;

export function run(): int32 {
    const value: Good = 7;
    return value;
}
