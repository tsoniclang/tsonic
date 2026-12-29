type U = { v: int32, a: int32 } | { b: int32, v: int32 };
function make(): U { return { b: 1, v: 6 }; }
export function run(): int32 { return make().v; }