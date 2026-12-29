// Generated sequence 188
import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

function* rows(): Sequence<int32> {
    try {
        const outside = started(pending(3));
        yield 22;
        try { return; } catch { record(30); }
    } finally { record(54); }
}
export function run(): int32[] {
    try { for (const n of rows()) { record(n); } } catch { record(9); }
    return notes();
}
