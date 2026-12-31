import { typefn } from "lang:comptime";
import { Clone } from "lang:capabilities";

type Id<X> = X;
type Both<F extends typefn<1, Clone>, T> = F<T>;

type Bad = Both<Id, int32>;

export function run(): int32 {
    return 7;
}
