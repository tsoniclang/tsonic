class Box<L extends comptime<boolean>> { @drop end(this: mut<Box<L>>): void { if (L) { throw new Error("x"); } } }
export function run(): int32 { const x = new Box<true>(); return 1; }