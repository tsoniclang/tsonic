import { characterCount } from "common:text";

export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) {
        throw new Error("The package grammar did not run");
    }
    if ("a😀b".characterCount() !== n) {
        throw new Error("Library call after literal");
    }
}
