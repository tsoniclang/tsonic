class Box<T> { @drop end(this: mut<Box<T>>): void { try { throw new Error("x"); } catch { } } }
export function run(): int32 { const x = new Box<int32>(); return 1; }