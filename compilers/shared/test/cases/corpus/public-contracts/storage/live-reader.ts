import { Block, read, end } from "lang:storage";
import { unsafe } from "lang:unsafe";

export function run(b: mut<Block<int32>>): int32 {
    const item: borrow<int32> = unsafe(() => read(b, 0));
    unsafe(() => end(b, 0));
    return item;
}
