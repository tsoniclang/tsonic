function next(log: mut<int32[]>, n: int32): int32 { log.push(n); return n; }
function more(log: mut<int32[]>, n: int32): int32[] { log.push(n); return [n]; }
function show(a: Slice<int32>): string { let s = ""; for (const x of a) { s = `${s}${x},`; } return s; }
export function run(): string { let log: int32[] = []; const l = [next(log, 1), ...more(log, 2), next(log, 3), ...more(log, 4)]; return `${show(log)}|${show(l)}`; }