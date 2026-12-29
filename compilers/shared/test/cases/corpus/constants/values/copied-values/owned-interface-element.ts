interface I { get(): int32; }
class Item implements I { get(): int32 { return 3; } }
function make(): I[1] { return [new Item()]; }
export function run(): void { const value = comptime(make()[0]); }