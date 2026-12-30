// Generated ways 8
import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

function leave(): void {
    const outside = started(pending(6));
    try { return; } catch { record(8); }
}
export function run(): int32[] {
    try { leave(); } catch { record(9); }
    return notes();
}
