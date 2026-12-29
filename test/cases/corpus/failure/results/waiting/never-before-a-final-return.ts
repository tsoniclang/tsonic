function stop(log: mut<int32[]>): never { log.push(8); throw new Error("stop"); }
function work() {
    let log: int32[] = [];
    try { return stop(log); } finally { return log[0]; }
}
export function run(): int32 { return work(); }