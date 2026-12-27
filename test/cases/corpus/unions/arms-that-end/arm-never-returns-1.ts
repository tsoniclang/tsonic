function stop(): never { return stop(); }
export function f(x: int32 | null): int32 { if (x === null) stop(); return x; }
export function main(): void {}