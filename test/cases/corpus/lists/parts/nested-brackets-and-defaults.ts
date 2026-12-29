function tick(log: mut<int32[]>, v: int32): int32 { log.push(v); return v; }
function make(log: mut<int32[]>, v: int32): { a: int32 | null } { log.push(v); return { a: null }; }
export function run(): int32 {
    let log: int32[] = [];
    const [[{ a = tick(log, 4) }, b], , { a: c = a + b }] = [[make(log, 1), 6], tick(log, 2), make(log, 3)];
    let r = c;
    for (const x of log) r = r * 10 + x;
    return r;
}