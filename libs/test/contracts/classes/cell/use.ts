import { Cell } from "common:cell";

export function main(): void {
    const c = new Cell<uint32>(1);
    if (c.replace(4) !== 1 || c.get() !== 4) {
        throw new Error("Lost old value");
    }
    c.set(5);
    if (c.get() !== 5) {
        throw new Error("Store");
    }
}
