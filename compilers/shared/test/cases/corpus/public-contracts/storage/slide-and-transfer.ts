import { allocate, put, slide, transfer, free, take, capacity } from "lang:storage";
import { unsafe } from "lang:unsafe";

export function run(count: uint32): int32 {
    let old = allocate<int32>(count + 1);
    let next = allocate<int32>(count);
    let i: uint32 = 0;
    while (i < count) {
        unsafe(() => put(old, i, int32(i) + 1));
        i += 1;
    }
    unsafe(() => slide(old, 1, 0, count));
    unsafe(() => slide(old, 0, 1, count));
    unsafe(() => transfer(next, 0, old, 0, count));
    unsafe(() => free(move(old)));
    let result: int32 = 0;
    let j: uint32 = 0;
    while (j < capacity(next)) {
        result = result * 10 + unsafe(() => take(next, j));
        j += 1;
    }
    unsafe(() => free(move(next)));
    return result;
}
