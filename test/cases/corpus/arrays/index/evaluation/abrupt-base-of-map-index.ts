function map(n: int32): Map<int32, int32> { return new Map<int32, int32>(); }
function end(log: mut<int32[]>): never { log.add(1); throw new Error("end"); }
function later(log: mut<int32[]>): int32 { log.add(2); return 0; }
export function run(): int32 {
    let log: int32[] = [];
    try { const x = map(end(log))[later(log)]; }
    catch (e) {
        if (e.message === "end" && log.count === 1) return log[0];
    }
    return 0;
}