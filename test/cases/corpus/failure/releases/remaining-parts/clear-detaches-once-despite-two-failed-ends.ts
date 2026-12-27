import { record as note, notes, started } from "./boundary";
function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally {
        note(n);
        if (n === 3) throw new Error("first");
        if (n === 2) throw new Error("last");
    }
}
export function run(): int32[] {
    let xs: Sequence<int32>[] = [started(pending(1)), started(pending(2)), started(pending(3))];
    try { xs.clear(); }
    catch (e) { if (xs.count === 0 && e.message === "last") note(9); }
    xs.clear();
    return notes();
}