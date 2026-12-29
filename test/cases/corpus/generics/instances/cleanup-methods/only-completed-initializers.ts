import { record, notes } from "./boundary";
class Box<N extends comptime<int32>> {
    @drop end(this: mut<Box<N>>): void { record(N); }
}
function begin(ok: boolean): Box<7> {
    if (!ok) throw new Error("no box");
    return new Box<7>();
}
export function run(ok: boolean): int32[] {
    try { const value = begin(ok); record(1); } catch { record(2); }
    return notes();
}
