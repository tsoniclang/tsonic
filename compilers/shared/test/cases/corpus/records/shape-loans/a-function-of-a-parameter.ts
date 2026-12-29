function go<T>(holder: T): int32 { if (has<{ callback: () => int32 }>(holder)) return holder.callback(); return 0; }
function three(): int32 { return 3; }
export function run(): int32 { return go<{ callback: () => int32 }>({ callback: three }) * 10 + go<int32>(1); }