import { condition, typefn } from "lang:comptime";
import { Copy } from "lang:capabilities";

interface Ordered {
    rank(): int32;
}
class SortedByRank<T extends Ordered> {}
interface Sorted<P extends condition, F extends typefn<[T: P]>> {}

type Bad = Sorted<Copy, SortedByRank>;

export function run(): int32 {
    return 7;
}
