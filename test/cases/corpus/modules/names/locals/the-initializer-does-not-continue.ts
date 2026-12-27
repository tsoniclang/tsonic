function stop(): never { throw new Error("stopped"); }
export function run(): int32 { let slot = stop(); }