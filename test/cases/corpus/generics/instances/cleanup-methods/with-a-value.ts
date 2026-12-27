class Box<T> { @drop end(this: mut<Box<T>>): void { throw new Error("x"); } }
export function run(): int32 { const x = new Box<int32>(); return 1; }