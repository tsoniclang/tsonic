import { next, find, join, start } from "common:text";

export function run(pairs: uint32): uint32 {
    let parts: string[] = [];
    for (let i: uint32 = 0; i < pairs; i += 1) parts.push("a,");
    const text = parts.join("");
    let cursor = text.start();
    let count: uint32 = 0;
    while (true) {
        const hit = text.find(",", cursor);
        if (hit === null) return count;
        const after = text.next(hit);
        if (after === null) throw new Error("missing boundary after separator");
        cursor = after;
        count += 1;
    }
}
