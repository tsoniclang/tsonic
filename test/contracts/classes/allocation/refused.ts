import { Allocation } from "common:allocation";
import { unsafe } from "lang:unsafe";

// Refuse the indicated use. Returning raw storage requires an acknowledgement.
export function main(): void {
    const a = new Allocation<uint32>(7);
    a.release();
}
