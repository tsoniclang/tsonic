function tick(log: mut<int32[]>, v: int32): int32 { log.push(v); return v; }
function make(log: mut<int32[]>, v: int32): { a: int32 | null } { log.push(v); return { a: null }; }
export function run(): int32 {
    let log: int32[] = [];
    const [{ a = tick(log, 3) }, { a: b = tick(log, 4) }] = [make(log, 1), make(log, 2)];
    let r = a * 10 + b;
    for (const x of log) r = r * 10 + x;
    return r;
}