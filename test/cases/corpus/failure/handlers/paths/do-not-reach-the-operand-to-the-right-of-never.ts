function stop(): never { throw new Error("first"); }
function later(): int32 { throw new Error("second"); }
function f(): int32 { const n = stop() + later(); }
export function run(): int32 { return f(); }