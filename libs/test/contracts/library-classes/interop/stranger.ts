import { Unknown } from "common:interop";

export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) {
        throw new Error("The package grammar did not run");
    }
    const result = Unknown.from(n).asNumber<int32>();
    if (result === null || result !== 3) {
        throw new Error("Library call after literal");
    }
}
