import { record as note, notes } from "./boundary";
import { later } from "./turn";
async function pending(n: owned<int32>): Task<void> {
    try { await later(); }
    finally {
        note(n);
        if (n === 3) throw new Error("first");
        if (n === 2) throw new Error("last");
    }
}
export function run(): int32[] {
    let xs: Task<void>[] = [pending(1), pending(2), pending(3)];
    try { xs.clear(); }
    catch (e) { if (xs.count === 0 && e.message === "last") note(9); }
    xs.clear();
    return notes();
}