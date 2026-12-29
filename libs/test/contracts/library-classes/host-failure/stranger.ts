import { hostFailure } from "common:host-failure";

export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) {
        throw new Error("The package grammar did not run");
    }
    if (hostFailure(new Error(`${n}`)) !== null) {
        throw new Error("Library call after literal");
    }
}
