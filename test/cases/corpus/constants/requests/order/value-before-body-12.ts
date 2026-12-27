const a = x1();
function x1(): int32 { if (b === 2) return 1; }
const b = x2();
function x2(): int32 { if (c === 3) return 2; }
const c = x3();
function x3(): int32 { return 3; }
export function f(): int32 { return a * 100 + b * 10 + c; }