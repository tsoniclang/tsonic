function call(holder: { callback: (n: int32) => int32 }): int32 { return holder.callback(2); }
export function run(n: int32): int32 { return call({ callback: (m: int32): int32 => m + n }); }