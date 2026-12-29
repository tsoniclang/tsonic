import { Cell } from "common:cell";

// Refuse the indicated use. A growable list is not Copy.
export function main(): void {
    const c = new Cell<uint32[]>([1]);
    c.get();
}
