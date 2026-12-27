interface Run { run(k: () => int32): int32; }
class Worker implements Run { run(k: () => int32): int32 { return k(); } }
function apply<T extends Run>(worker: T): int32 { return worker.run(() => 7); }
export function run(): int32 { return apply(new Worker()); }