interface I { get(): int32; }
class Item implements I { get(): int32 { return 3; } }
function make(): I[1] { return [new Item()]; }
export function run(): int32 { return comptime(make()[0].get()); }