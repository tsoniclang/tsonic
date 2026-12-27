interface I { get(): int32; }
class Item implements I { get(): int32 { return 3; } }
function make(): I { return new Item(); }
class Bad { @drop end(this: mut<Bad>): void { throw new Error("drop"); } }
export function run(): void { const value = comptime(({ err: new Bad(), v: [make()] }).v); }