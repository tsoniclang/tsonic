import { typefn } from "lang:comptime";
class Box<T> {}
type Boxes<T> = Box<T>;
class Use<F extends typefn<1>> {}
function pick(b: Use<Box>): int32 {
    return 12;
}
export function run(): int32 {
    return pick(new Use<Boxes>());
}
