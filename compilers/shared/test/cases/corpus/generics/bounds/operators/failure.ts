function divide<T extends Divide>(x: T, y: T): T { return x / y; }
export function run(): int32 { try { return divide<int32>(8, 0); } catch { return 42; } }
