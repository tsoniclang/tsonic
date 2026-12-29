class Box { all: (() => int32)[]; constructor(f: owned<() => int32>) { this.all = []; this.all.push(move(f)); } }
function mix(a: mut<Box>, b: mut<Box>): void { const f = b.all.pop(); if (f !== null) a.all.push(move(f)); }
export function run(): int32 { const n: int32 = 2; let a = new Box(() => 1); let b = new Box(() => n); mix(a, b); return a.all[1](); }