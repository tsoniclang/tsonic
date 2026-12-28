import { message } from "common:failure";

export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) throw new Error("The package grammar did not run");
    if (new Error(`${n}`).message() !== "3") throw new Error("Library call after literal");
}
