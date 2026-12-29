function go<T extends { callback: () => int32 }>(x: T): int32 { return x.callback(); }
function three(): int32 { return 3; }
export function run(): int32 { return go({ callback: three }); }