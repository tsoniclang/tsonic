import { allocate, put, read, take } from "lang:storage";
import { unsafe } from "lang:unsafe";
export function main(): void {
    let storage = allocate<uint32>(1);
    unsafe(() => put(storage, 0, 8));
    const value: uint32 = unsafe(() => read(storage, 0));
    if (unsafe(() => take(storage, 0)) !== value) {
        throw new Error("Slot");
    }
}
