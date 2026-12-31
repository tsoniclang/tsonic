function stop(log: mut<int32[]>): never { log.push(8); throw new Error("stop"); }
function work() {
    let log: int32[] = [];
    try {
        try { return stop(log); }
        finally { throw new Error("final"); }
    } catch {
        return log[0];
    }
}
export function run(): int32 { return work(); }