function note(log: mut<int32[]>): void { log.push(7); }
function work(log: mut<int32[]>) {
    try { return note(log); } finally { log.push(8); return; }
}
export function run(): int32 {
    let log: int32[] = [];
    work(log);
    return log[0] * 10 + log[1];
}