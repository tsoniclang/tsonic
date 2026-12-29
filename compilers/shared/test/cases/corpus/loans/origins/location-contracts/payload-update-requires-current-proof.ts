
function clear(v: mut<int32 | null>): void { v = null; }
function inc(v: mut<int32>): void { v += 1; }
function edit(v: mut<int32>): mut<int32> { return v; }
function f(x: mut<int32 | null>): void { inc(x); }export function main(): void {}