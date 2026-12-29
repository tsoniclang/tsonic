// Generated task 192
import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

async function pause(): Task<void> {}
async function leave(): Task<void> {
    try {
        const outside = started(pending(2));
        await pause();
        try { return; } catch { record(4); }
    } finally { record(27); }
}
export async function run(): Task<int32[]> {
    try { await leave(); } catch { record(9); }
    return notes();
}
