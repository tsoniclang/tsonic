function before(log: mut<int32[]>): int32 { log.push(1); return 0; }
function end(log: mut<int32[]>): never { log.push(2); throw new Error("end"); }
function after(log: mut<int32[]>): int32 { log.push(3); return 1; }
export function run(): int32 {
    let log: int32[] = [];
    let items: int32[] = [1, 2];
    before(log);
    try { let [a, b]: mut<Slice<int32>> = items.slice(1).split(end(log)); }
    catch (e) {
        if (e.message !== "end" || log.len() !== 2 || items[1] !== 2) return 0;
        return log[0] * 10 + log[1];
    }
    return -1;
}