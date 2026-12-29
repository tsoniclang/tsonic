import { Allocation } from "common:allocation";
import { unsafe } from "lang:unsafe";

export function main(): void {
    const a = unsafe(() => new Allocation<uint32, uint32>(1, 7));
    unsafe(() => a.take());
    a.release();
}
