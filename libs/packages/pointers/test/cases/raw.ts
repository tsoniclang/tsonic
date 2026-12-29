import { unsafe } from "lang:unsafe";
import { pointer, Heap } from "@tsonic/pointers";

export function main(): void {
    let values: int32[] = [10, 20, 30];
    const base = unsafe(() => pointer(values.slice(1)));
    const last = unsafe(() => base.offset(1));
    unsafe(() => last.write(42));
    const answer = unsafe(() => last.read());
    const prior = unsafe(() => last.offset(-1));
    if (prior !== base || unsafe(() => prior.read()) !== 20) {
        throw new Error("offset");
    }
    if (values[0] !== 10 || values[1] !== 20 || values[2] !== answer || answer !== 42) {
        throw new Error("write");
    }

    const heap = new Heap<int32>();
    const empty = heap.allocate(0);
    unsafe(() => heap.release(empty, 0));
}
