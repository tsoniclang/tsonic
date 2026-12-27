function parse(text: string): int32 { return 1; }
function each(call: (text: string, index: uint32) => int32): int32 { return call("a", 1); }
export function run(): int32 { return each(parse); }