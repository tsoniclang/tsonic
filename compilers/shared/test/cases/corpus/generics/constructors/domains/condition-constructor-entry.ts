import { condition, typefn } from "lang:comptime";
import { Copy } from "lang:capabilities";

class Box<T> {}
interface Sorted<P extends condition, F extends typefn<[T: P]>> {}

type Ok = Sorted<Copy, Box>;

export function run(): int32 {
    return 7;
}
