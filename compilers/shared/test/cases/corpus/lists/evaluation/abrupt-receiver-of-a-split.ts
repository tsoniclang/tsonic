function end(log: mut<int32[]>): never { log.push(1); throw new Error("end"); }
function later(log: mut<int32[]>): int32 { log.push(2); return 0; }
export function run(): int32 {
    let log: int32[] = [];
    let items: int32[] = [5];
    try { let [a, b]: mut<Slice<int32>> = items.slice(end(log)).split(uint32(later(log))); }
    catch (e) {
        if (e.message === "end" && log.len() === 1 && items[0] === 5) return log[0];
    }
    return 0;
}