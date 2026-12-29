function on(call: (a: int32, b: int32) => void): int32 { return 1; }
function on(call: (a: int32, b: string) => void): int32 { return 2; }
export function run(): int32 { return on(x => { }); }