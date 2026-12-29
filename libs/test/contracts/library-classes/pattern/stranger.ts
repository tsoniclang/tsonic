import { RegExp } from "common:pattern";

export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) {
        throw new Error("The package grammar did not run");
    }
    if (!new RegExp("^[+]{3}$").test("+++") || n !== 3) {
        throw new Error("Library call after literal");
    }
}
